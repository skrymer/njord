package io.github.skrymer.njord.accounts.api

import com.jayway.jsonpath.JsonPath
import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.Transfer
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.nextCents
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.service.TransferRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.cancelWaiting
import io.github.skrymer.njord.isWaitingForLock
import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.awaitility.Awaitility.await
import org.jooq.DSLContext
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.math.BigDecimal
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.concurrent.Callable
import java.util.concurrent.Executors

/** Transfers pairing on their own after an Import and after an undo, as a month's transactions show them. */
@SpringBootTest
@AutoConfigureMockMvc
class TransferPairingTest {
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
    fun `importing a transfer's second side pairs it, each side naming the other's Account`() {
        // Given Everyday, whose transfer to Saver is imported and has no partner yet
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        importInto(everyday, importedTransaction(DAY, -cents))
        assertThat(partnersOf(everyday)).isEmpty()

        // When Saver's file with the other side is imported
        importInto(saver, importedTransaction(DAY.plusDays(1), cents))

        // Then each side is a Transfer with the other's Account
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
        assertThat(partnersOf(saver)).containsExactly(everyday.id)
    }

    @Test
    fun `undoing the Import of one side pairs the other with the candidate it had left`() {
        // Given Everyday's transfer paired with a file imported into the wrong Account, then the right one's file
        val everyday = accounts.storeAccount()
        val wrong = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        importInto(everyday, importedTransaction(DAY, -cents))
        val mistake = importInto(wrong, importedTransaction(DAY.plusDays(1), cents))
        importInto(saver, importedTransaction(DAY.plusDays(1), cents))
        assertThat(partnersOf(everyday)).containsExactly(wrong.id)

        // When the user undoes the mistake
        undo(mistake)

        // Then the transfer is paired with Saver's side
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
        assertThat(partnersOf(saver)).containsExactly(everyday.id)
    }

    @Test
    fun `transactions stored before njord paired Transfers pair at the next Import, unless its file is refused`() {
        // Given both sides of a transfer, stored without pairing as an earlier release did
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        imports.storeImport(everyday, importedTransaction(DAY, -cents))
        imports.storeImport(saver, importedTransaction(DAY, cents))

        // When a file that is refused is imported, and then one that adds no rows
        send(everyday, "not a CommBank file")
        val afterRefused = partnersOf(everyday)
        importInto(everyday)

        // Then the refused one paired nothing, and the other paired the two
        assertThat(afterRefused).isEmpty()
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
    }

    @Test
    fun `a transfer's two sides pair when both their files are imported at once`() {
        // Given an Import of Saver's side that hasn't committed yet
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        whileUncommitted({ importInto(saver, importedTransaction(DAY, cents)) }) {
            // When Everyday's side is imported meanwhile
            importInto(everyday, importedTransaction(DAY, -cents))
        }

        // Then the two are paired
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
    }

    @Test
    fun `two undos at once pair the two sides they leave as each other's only candidate`() {
        // Given Everyday's transfer paired with a file imported into the wrong Account, and two more candidates
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        importInto(everyday, importedTransaction(DAY, -cents))
        val mistake = importInto(accounts.storeAccount(), importedTransaction(DAY, cents))
        val another = importInto(accounts.storeAccount(), importedTransaction(DAY, cents))
        importInto(saver, importedTransaction(DAY, cents))

        // When the user undoes the one mistake while the other's undo hasn't committed yet
        whileUncommitted({ undo(mistake) }) { undo(another) }

        // Then the transfer is paired with the candidate left
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
    }

    @Test
    fun `a pair stays when a file overlaps it, and when another candidate is imported later`() {
        // Given a transfer from Everyday paired with Saver's side
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val rabo = accounts.storeAccount()
        val cents = nextCents()
        val intoSaver = importedTransaction(DAY.plusDays(1), cents)
        importInto(everyday, importedTransaction(DAY, -cents))
        importInto(saver, intoSaver)

        // When a file of Saver's holding its side again is imported, and then Rabo's with one that matches too
        importInto(saver, importedTransaction(DAY.plusDays(8), nextCents(), "Interest"), intoSaver)
        importInto(rabo, importedTransaction(DAY, cents))

        // Then the two are still paired, and Rabo's is not
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
        assertThat(partnersOf(saver)).containsExactly(everyday.id)
        assertThat(partnersOf(rabo)).isEmpty()
    }

    @Test
    fun `an Import whose pairing fails changes nothing - it isn't in the history, and its row isn't held`() {
        // Given Everyday's side of a transfer, which another transaction is pairing, so pairing it again waits
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        val out = importedTransaction(DAY, -cents)
        importInto(everyday, out)
        val result = Executors.newSingleThreadExecutor().use { caller ->
            TransactionTemplate(transactions).execute { holder ->
                val rival = accounts.storeAccount()
                imports.storeImport(rival, importedTransaction(DAY, cents))
                val sides = transfers.unpaired().filter { it.account in setOf(everyday, rival) }
                transfers.pair(Transfer.unambiguousAmong(sides))

                // When Saver's side is imported, and PostgreSQL cancels the statement that waits
                val importing = caller.submit(Callable { send(saver, commBankFile(importedTransaction(DAY, cents))) })
                await().until { dsl.cancelWaiting() }
                holder.setRollbackOnly()
                importing.get()
            }
        }

        // Then the Import failed, and left neither itself nor its row nor a pair
        assertThat(result).hasFailed()
        assertThat(imports.newestFirst().map { it.account }).doesNotContain(saver)
        assertThat(imports.held(saver.id)).isEmpty()
        assertThat(partnersOf(everyday)).isEmpty()
    }

    /** Runs [first], and [second] on another thread until it ends or waits for [first], which then commits. */
    private fun whileUncommitted(first: () -> Unit, second: () -> Unit) {
        Executors.newSingleThreadExecutor().use { other ->
            val meanwhile = TransactionTemplate(transactions).execute {
                first()
                other.submit(second).also { running -> await().until { running.isDone || dsl.isWaitingForLock() } }
            }
            meanwhile.get()
        }
    }

    /** Undoes the Import, as its details sheet does. */
    private fun undo(import: Long) =
        assertThat(mvc.post().uri("/api/imports/$import/undo").with(localCaller()).exchange()).hasStatusOk()

    /** The id of the Account on the other side of each Transfer among [account]'s transactions in [DAY]'s month. */
    private fun partnersOf(account: Account): List<Long> {
        val result = mvc.get().uri("/api/money-in-out/transactions?month=2026-08").with(localCaller()).exchange()
        assertThat(result).hasStatus(200)
        val partners: List<Number> =
            JsonPath.read(result.response.contentAsString, "$[?(@.account.id == ${account.id})].transfer.account.id")
        return partners.map { it.toLong() }
    }

    /** Imports a CommBank file of [rows] into [account], and returns the Import's id. */
    private fun importInto(account: Account, vararg rows: ImportedTransaction): Long {
        val result = send(account, commBankFile(*rows))
        assertThat(result).hasStatus(201)
        return JsonPath.read<Number>(result.response.contentAsString, "$.id").toLong()
    }

    /** Sends a file of [content] to be imported into [account], as the dialog does. */
    private fun send(account: Account, content: String) =
        mvc.post().uri("/api/accounts/${account.id}/imports").with(localCaller())
            .multipart().file(MockMultipartFile("file", "made-up.csv", "text/csv", content.toByteArray()))
            .exchange()

    /** A CommBank export of [rows]. */
    private fun commBankFile(vararg rows: ImportedTransaction): String {
        val lines = rows.map { """"${it.date.format(DATE)}","${it.description}","${dollars(it)}","0.00"""" }
        return (listOf(HEADER) + lines).joinToString("\n")
    }

    private fun dollars(row: ImportedTransaction) = BigDecimal.valueOf(row.amount.value, 2).toPlainString()

    private companion object {
        /** Mid-month, so 5 days either side stay in it. */
        val DAY: LocalDate = LocalDate.of(2026, 8, 14)
        val DATE: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy")
        const val HEADER = """"Transaction Date","Description","Amount","Balance""""
    }
}
