package io.github.skrymer.njord.accounts.api

import com.jayway.jsonpath.JsonPath
import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.nextCents
import io.github.skrymer.njord.accounts.pairBetween
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.service.TransferRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.cancelledByWaiting
import io.github.skrymer.njord.localapi.localCaller
import io.github.skrymer.njord.whileUncommitted
import org.assertj.core.api.Assertions.assertThat
import org.jooq.DSLContext
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.transaction.PlatformTransactionManager
import java.time.LocalDate

/** The user unpairing a Transfer, and what njord then remembers, as a month's transactions show it. */
@SpringBootTest
@AutoConfigureMockMvc
class UnpairTransferTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    @Autowired
    lateinit var transfers: TransferRepository

    @Autowired
    lateinit var dsl: DSLContext

    @Autowired
    lateinit var transactions: PlatformTransactionManager

    @Test
    fun `unpairing a Transfer leaves both its transactions in no Transfer`() {
        // Given a transfer from Everyday paired with Saver's side
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        importInto(everyday, importedTransaction(DAY, -cents))
        importInto(saver, importedTransaction(DAY, cents))
        assertThat(partnersOf(everyday)).containsExactly(saver.id)

        // When the user unpairs it
        val result = unpair(everyday, saver)

        // Then neither side is a Transfer any more
        assertThat(result).hasStatus(204)
        assertThat(partnersOf(everyday)).isEmpty()
        assertThat(partnersOf(saver)).isEmpty()
    }

    @Test
    fun `later Imports and undos never pair the two again, not even a file that holds one of them`() {
        // Given a Transfer from Everyday to Saver the user unpaired
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val into = importedTransaction(DAY, nextCents())
        importInto(everyday, importedTransaction(DAY, -into.amount.value))
        importInto(saver, into)
        unpair(everyday, saver)

        // When Saver's file is imported again with a newer row, and that Import is undone
        val overlapping = importInto(saver, importedTransaction(DAY.plusDays(8), nextCents(), "Interest"), into)
        val afterImport = partnersOf(everyday)
        mvc.requestUndo(overlapping)

        // Then the two are still in no Transfer after each
        assertThat(afterImport).isEmpty()
        assertThat(partnersOf(everyday)).isEmpty()
    }

    @Test
    fun `unpairing pairs a side at once with the one candidate it has left`() {
        // Given Everyday's transfer paired with Saver's side, and Rabo's, imported later, that matches too
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val rabo = accounts.storeAccount()
        val cents = nextCents()
        importInto(everyday, importedTransaction(DAY, -cents))
        importInto(saver, importedTransaction(DAY.plusDays(1), cents))
        importInto(rabo, importedTransaction(DAY.plusDays(2), cents))
        assertThat(partnersOf(everyday)).containsExactly(saver.id)

        // When the user unpairs it
        unpair(everyday, saver)

        // Then Everyday's is paired with Rabo's, and Saver's is in no Transfer
        assertThat(partnersOf(everyday)).containsExactly(rabo.id)
        assertThat(partnersOf(rabo)).containsExactly(everyday.id)
        assertThat(partnersOf(saver)).isEmpty()
    }

    @Test
    fun `unpairing a Transfer a second time is a conflict, saying so, and leaves the pair a side has made since`() {
        // Given a Transfer from Everyday to Saver the user unpaired, whose money out then paired with Rabo's side
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val rabo = accounts.storeAccount()
        val cents = nextCents()
        importInto(everyday, importedTransaction(DAY, -cents))
        importInto(saver, importedTransaction(DAY, cents))
        unpair(everyday, saver)
        importInto(rabo, importedTransaction(DAY, cents))

        // When a caller unpairs Everyday and Saver again
        val result = unpair(everyday, saver)

        // Then it is a conflict, saying why, and Everyday's is still paired with Rabo's
        assertThat(result).hasStatus(409)
        assertThat(result).bodyJson().extractingPath("$.detail")
            .isEqualTo("These two transactions are no longer paired as a Transfer")
        assertThat(partnersOf(everyday)).containsExactly(rabo.id)
    }

    @Test
    fun `unpairing while an Import runs pairs a side with the candidate that Import brings`() {
        // Given a Transfer from Everyday to Saver, and an Import of Rabo's side that hasn't committed yet
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val rabo = accounts.storeAccount()
        val cents = nextCents()
        importInto(everyday, importedTransaction(DAY, -cents))
        importInto(saver, importedTransaction(DAY, cents))
        val out = transactionOf(everyday)
        val into = transactionOf(saver)
        dsl.whileUncommitted(transactions, { importInto(rabo, importedTransaction(DAY, cents)) }) {
            // When the user unpairs the Transfer meanwhile
            unpair(out, into)
        }

        // Then Everyday's is paired with Rabo's
        assertThat(partnersOf(everyday)).containsExactly(rabo.id)
    }

    @Test
    fun `an unpair whose pairing fails changes nothing - the pair stays, and its match isn't rejected`() {
        // Given a Transfer from Everyday to Saver, and Rabo's side, which another transaction is pairing
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val rabo = accounts.storeAccount()
        val cents = nextCents()
        imports.storeImport(everyday, importedTransaction(DAY, -cents))
        imports.storeImport(saver, importedTransaction(DAY, cents))
        transfers.pairBetween(everyday, saver)
        imports.storeImport(rabo, importedTransaction(DAY, cents))
        val match = Match(transactionOf(everyday), transactionOf(saver))

        // When the user unpairs it, and PostgreSQL cancels the statement that waits
        val result = dsl.cancelledByWaiting(
            transactions,
            first = {
                val rival = accounts.storeAccount()
                imports.storeImport(rival, importedTransaction(DAY, -cents))
                transfers.pairBetween(rabo, rival)
            },
            second = { unpair(match.outId, match.intoId) },
        )

        // Then the unpair failed, the two are still paired, and nothing remembers them as rejected
        assertThat(result).hasFailed()
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
        assertThat(partnersOf(saver)).containsExactly(everyday.id)
        assertThat(transfers.rejected()).doesNotContain(match)
    }

    @Test
    fun `a transaction that looks the same as the rejected one pairs, as only that one match is rejected`() {
        // Given a Transfer from Everyday to Saver the user unpaired
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val into = importedTransaction(DAY.plusDays(1), nextCents())
        importInto(everyday, importedTransaction(DAY, -into.amount.value))
        importInto(saver, into)
        val rejected = transactionOf(saver)
        unpair(transactionOf(everyday), rejected)

        // When Saver's next file holds that row twice, so its second is new
        importInto(saver, into, into)

        // Then Everyday's is paired with the new one, and the rejected one is in no Transfer
        val second = mvc.transactionsOf(saver, MONTH).single { it != rejected }
        assertThat(mvc.partnerTransactionsOf(everyday, MONTH)).containsExactly(second)
        assertThat(partnersOf(saver)).containsExactly(everyday.id)
    }

    @Test
    fun `undoing the Import of either side forgets the rejected match, so importing it again pairs the two`() {
        for (side in listOf("money out", "money in")) {
            // Given a Transfer from Everyday to Saver the user unpaired
            val everyday = accounts.storeAccount()
            val saver = accounts.storeAccount()
            val cents = nextCents()
            val moneyOut = importedTransaction(DAY, -cents)
            val moneyIn = importedTransaction(DAY, cents)
            val out = importInto(everyday, moneyOut)
            val into = importInto(saver, moneyIn)
            unpair(everyday, saver)

            // When the user undoes the Import of one side, and imports its file again
            val (import, account, row) =
                if (side == "money out") Triple(out, everyday, moneyOut) else Triple(into, saver, moneyIn)
            mvc.requestUndo(import)
            importInto(account, row)

            // Then the two are paired
            assertThat(partnersOf(everyday)).describedAs(side).containsExactly(saver.id)
        }
    }

    @Test
    fun `an unpaired Transfer's sides count again, each in its own month and under the Category it had`() {
        // Given a Transfer that left Everyday on June 2025's last day and reached Saver in July
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        importInto(everyday, importedTransaction(LocalDate.of(2025, 6, 30), -cents))
        importInto(saver, importedTransaction(LocalDate.of(2025, 7, 1), cents))
        val (june, july) = juneAndJuly()
        val out = mvc.transactionsOf(everyday, "2025-06").single()
        val into = mvc.transactionsOf(saver, "2025-07").single()

        // When the user unpairs it
        unpair(out, into)

        // Then June has that much more Money out and July that much more Money in, and both are Uncategorised
        assertThat(juneAndJuly()).containsExactly(
            june.copy(second = june.second - cents),
            july.copy(first = july.first + cents),
        )
        assertThat(mvc.categoriesOf(everyday, "2025-06") + mvc.categoriesOf(saver, "2025-07"))
            .containsExactly("Uncategorised", "Uncategorised")
    }

    /** June's and July 2025's Money in and Money out, in cents. */
    private fun juneAndJuly(): List<Pair<Long, Long>> {
        val result = mvc.get().uri("/api/money-in-out?today=2025-07-31").with(localCaller()).exchange()
        val months = JsonPath.read<List<Map<String, Number>>>(result.response.contentAsString, "$.months").takeLast(2)
        return months.map { it.getValue("moneyInCents").toLong() to it.getValue("moneyOutCents").toLong() }
    }

    /** Unpairs the one transaction [from] holds and the one [to] holds, as the Transfer's sheet does. */
    private fun unpair(from: Account, to: Account) = unpair(transactionOf(from), transactionOf(to))

    private fun unpair(out: Long, into: Long) =
        mvc.delete().uri("/api/transfers/$out/$into").with(localCaller()).exchange()

    private fun transactionOf(account: Account) = mvc.transactionsOf(account, MONTH).single()

    private fun partnersOf(account: Account) = mvc.partnersOf(account, MONTH)

    private fun importInto(account: Account, vararg rows: ImportedTransaction) = mvc.importInto(account, *rows)

    private companion object {
        const val MONTH = "2026-08"

        /** Mid-month, so 5 days either side stay in [MONTH]. */
        val DAY: LocalDate = LocalDate.of(2026, 8, 14)
    }
}
