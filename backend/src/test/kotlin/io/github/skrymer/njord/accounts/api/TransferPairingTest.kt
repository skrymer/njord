package io.github.skrymer.njord.accounts.api

import com.jayway.jsonpath.JsonPath
import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.nextCents
import io.github.skrymer.njord.accounts.pairBetween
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
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.time.LocalDate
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
    fun `a transfer over a month's end pairs, and each side is marked in its own month`() {
        // Given money that left Everyday on November's last day, and reached Saver on December's first
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        val lastDay = LocalDate.of(2026, 11, 30)

        // When both files are imported
        importInto(everyday, importedTransaction(lastDay, -cents))
        importInto(saver, importedTransaction(lastDay.plusDays(1), cents))

        // Then November marks Everyday's side and December Saver's, each with the other's Account
        assertThat(partnersOf(everyday, "2026-11")).containsExactly(saver.id)
        assertThat(partnersOf(saver, "2026-12")).containsExactly(everyday.id)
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
    fun `undoing the Import of the side money left from unpairs the other, which has no candidate left`() {
        // Given a transfer from Everyday paired with Saver's side
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        val out = importInto(everyday, importedTransaction(DAY, -cents))
        importInto(saver, importedTransaction(DAY, cents))
        assertThat(partnersOf(saver)).containsExactly(everyday.id)

        // When the user undoes Everyday's Import
        undo(out)

        // Then Saver's side is held, and no Transfer any more
        assertThat(imports.held(saver.id)).hasSize(1)
        assertThat(partnersOf(saver)).isEmpty()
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
        mvc.importFile(everyday.id, "not a CommBank file")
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
    fun `importing an undone file again leaves the pair its undo made, until that pair's other Import is undone`() {
        // Given Everyday's transfer paired with Saver's side, and one of Rabo's that matches too
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val rabo = accounts.storeAccount()
        val into = importedTransaction(DAY, nextCents())
        importInto(everyday, importedTransaction(DAY, -into.amount.value))
        val undone = importInto(saver, into)
        val another = importInto(rabo, into)

        // When the user undoes Saver's Import, imports its file again, and then undoes Rabo's
        undo(undone)
        importInto(saver, into)
        val afterImport = partnersOf(everyday)
        undo(another)

        // Then the transfer stayed paired with Rabo's side, and is Saver's again once that is gone
        assertThat(afterImport).containsExactly(rabo.id)
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
    }

    @Test
    fun `an Import whose pairing fails changes nothing - it isn't in the history, and its row isn't held`() {
        // Given Everyday's side of a transfer, which another transaction is pairing, so pairing it again waits
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        importInto(everyday, importedTransaction(DAY, -cents))
        val into = importedTransaction(DAY, cents)

        // When Saver's side is imported, and PostgreSQL cancels the statement that waits
        val result = cancelledWhilePaired(everyday, rivalSide = into) {
            mvc.importFile(saver.id, commBankFile(listOf(into)))
        }

        // Then the Import failed, and left neither itself nor its row nor a pair
        assertThat(result).hasFailed()
        assertThat(imports.newestFirst().map { it.account }).doesNotContain(saver)
        assertThat(imports.held(saver.id)).isEmpty()
        assertThat(partnersOf(everyday)).isEmpty()
    }

    @Test
    fun `an undo whose pairing fails changes nothing - the Import is still imported, its row held and paired`() {
        // Given Everyday's transfer paired with a mistaken file, and Saver's side, which another transaction is pairing
        val everyday = accounts.storeAccount()
        val wrong = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        importInto(everyday, importedTransaction(DAY, -cents))
        val mistake = importInto(wrong, importedTransaction(DAY, cents))
        importInto(saver, importedTransaction(DAY, cents))
        val before = imports.find(mistake)

        // When the user undoes the mistake, and PostgreSQL cancels the statement that waits
        val result = cancelledWhilePaired(saver, rivalSide = importedTransaction(DAY, -cents)) { requestUndo(mistake) }

        // Then the undo failed, and the Import, its row and its pair are as they were
        assertThat(result).hasFailed()
        assertThat(imports.find(mistake)).isEqualTo(before)
        assertThat(imports.held(wrong.id)).hasSize(1)
        assertThat(partnersOf(everyday)).containsExactly(wrong.id)
    }

    /**
     * What [request] answers when the pairing it does is cancelled: it waits for another transaction, rolled back
     * after, that is pairing [account]'s transaction with a rival Account's [rivalSide].
     */
    private fun cancelledWhilePaired(
        account: Account,
        rivalSide: ImportedTransaction,
        request: () -> MvcTestResult,
    ): MvcTestResult? = Executors.newSingleThreadExecutor().use { caller ->
        TransactionTemplate(transactions).execute { holder ->
            val rival = accounts.storeAccount()
            imports.storeImport(rival, rivalSide)
            transfers.pairBetween(account, rival)
            val requested = caller.submit(Callable { request() })
            await().until { dsl.cancelWaiting() }
            holder.setRollbackOnly()
            requested.get()
        }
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
    private fun undo(import: Long) = assertThat(requestUndo(import)).hasStatusOk()

    private fun requestUndo(import: Long) =
        mvc.post().uri("/api/imports/$import/undo").with(localCaller()).exchange()

    /** The id of the Account on the other side of each Transfer among [account]'s transactions in [month]. */
    private fun partnersOf(account: Account, month: String = "2026-08"): List<Long> {
        val result = mvc.get().uri("/api/money-in-out/transactions?month=$month").with(localCaller()).exchange()
        assertThat(result).hasStatus(200)
        val partners: List<Number> =
            JsonPath.read(result.response.contentAsString, "$[?(@.account.id == ${account.id})].transfer.account.id")
        return partners.map { it.toLong() }
    }

    /** Imports a CommBank file of [rows] into [account], and returns the Import's id. */
    private fun importInto(account: Account, vararg rows: ImportedTransaction): Long {
        val result = mvc.importFile(account.id, commBankFile(rows.toList()))
        assertThat(result).hasStatus(201)
        return JsonPath.read<Number>(result.response.contentAsString, "$.id").toLong()
    }

    private companion object {
        /** Mid-month, so 5 days either side stay in the month [partnersOf] reads. */
        val DAY: LocalDate = LocalDate.of(2026, 8, 14)
    }
}
