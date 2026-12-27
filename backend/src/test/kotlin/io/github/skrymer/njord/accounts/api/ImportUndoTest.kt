package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.domain.ImportStatus
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.accounts.storeRefusedImport
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.awaitility.Awaitility.await
import org.jooq.DSLContext
import org.jooq.impl.DSL
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.time.LocalDate
import java.util.concurrent.Callable
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors

/** Undoing a whole Import, `POST /api/imports/{id}/undo`, which its details sheet calls. */
@SpringBootTest
@AutoConfigureMockMvc
class ImportUndoTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    @Autowired
    lateinit var dsl: DSLContext

    @Autowired
    lateinit var transactions: PlatformTransactionManager

    @Test
    fun `undoing an Import removes the rows it added and leaves an earlier Import's, the ones it skipped included`() {
        // Given an Account with a coffee, and a later Import that skipped the coffee and added a book
        val account = accounts.storeAccount()
        imports.storeImport(account, COFFEE)
        val later = imports.storeImport(account, BOOK, COFFEE)

        // When the user undoes the later Import
        val result = undo(later.id)

        // Then the Account holds the coffee alone, as it did before that Import
        assertThat(result).hasStatusOk()
        assertThat(imports.held(account.id).map { it.transaction }).containsExactly(COFFEE)
    }

    @Test
    fun `an undone Import stays in the history as undone, with its counts and a flagged one's reason`() {
        // Given an Account with a coffee, and a flagged Import that skipped it and added a row of another Account's
        val account = accounts.storeAccount()
        val first = imports.storeImport(account, COFFEE)
        val flagged = imports.storeImport(account, INTEREST, COFFEE)

        // When the user undoes the flagged one
        val result = undo(flagged.id)

        // Then the history holds it as undone, its reason and counts as they were, and the earlier Import unchanged
        val history = history()
        val own = "$[?(@.account.id == ${account.id})]"
        history.extractingPath("$own.id").isEqualTo(listOf(flagged.id.toInt(), first.id.toInt()))
        history.extractingPath("$own.status").isEqualTo(listOf("UNDONE", "IMPORTED"))
        history.extractingPath("$own.reason").isEqualTo(listOf(flagged.reason, null))
        history.extractingPath("$own.added").isEqualTo(listOf(1, 1))
        // and the undo answered with that same Import
        assertThat(result).bodyJson().isLenientlyEqualTo(
            """{"id":${flagged.id},"status":"UNDONE","added":1,"skipped":1}""",
        )
        assertThat(result).bodyJson().extractingPath("$.reason").isEqualTo(flagged.reason)
    }

    @Test
    fun `undoing a refused Import is a conflict, saying it has nothing to undo, and it stays refused`() {
        // Given an Import whose file was refused
        val account = accounts.storeAccount()
        val refused = imports.storeRefusedImport(account)

        // When a caller undoes it
        val result = undo(refused.id)

        // Then it is a conflict, saying why, and the history still holds it as refused
        assertThat(result).hasStatus(409)
        assertThat(result).bodyJson().extractingPath("$.detail")
            .isEqualTo("Import ${refused.id} was refused, so there is nothing to undo")
        assertThat(imports.newestFirst().single { it.id == refused.id }).isEqualTo(refused)
    }

    @Test
    fun `undoing an Import a second time is a conflict, saying it is already undone`() {
        // Given an Import the user has undone, whose file was then imported again
        val account = accounts.storeAccount()
        val undone = imports.storeImport(account, COFFEE)
        undo(undone.id)
        imports.storeImport(account, COFFEE)

        // When a caller undoes the first one again
        val result = undo(undone.id)

        // Then it is a conflict, saying why, and the Account still holds what the second Import added
        assertThat(result).hasStatus(409)
        assertThat(result).bodyJson().extractingPath("$.detail").isEqualTo("Import ${undone.id} is already undone")
        assertThat(imports.held(account.id).map { it.transaction }).containsExactly(COFFEE)
    }

    @Test
    fun `an undo that fails partway changes nothing - the Import is still imported, and its rows held`() {
        // Given an Import whose row another transaction holds, so its undo stops where it removes the row
        val account = accounts.storeAccount()
        val import = imports.storeImport(account, COFFEE)
        val holder = TransactionTemplate(transactions)
        val result = Executors.newSingleThreadExecutor().use { caller ->
            holder.execute {
                dsl.selectFrom(IMPORTED_TRANSACTION).where(IMPORTED_TRANSACTION.IMPORT_ID.eq(import.id))
                    .forUpdate().fetch()

                // When the user undoes it, and PostgreSQL cancels the statement that waits
                val undoing = caller.submit(Callable { undo(import.id) })
                await().until { cancelWaiting() }
                undoing.get()
            }
        }

        // Then the undo failed, and the Import and its row are as they were
        assertThat(result).hasFailed()
        assertThat(imports.newestFirst().single { it.id == import.id }).isEqualTo(import)
        assertThat(imports.held(account.id).map { it.transaction }).containsExactly(COFFEE)
    }

    @Test
    fun `undoing an Import that doesn't exist is refused as not found, naming the Import`() {
        // Given an Import id no Import has
        val missing = Long.MAX_VALUE

        // When a caller undoes it
        val result = undo(missing)

        // Then it is refused as not found, and the refusal names the Import
        assertThat(result).hasStatus(404)
        assertThat(result).bodyJson().extractingPath("$.detail").isEqualTo("No Import $missing")
    }

    @Test
    fun `the history says which Imports can be undone - an imported or flagged one, not a refused or undone one`() {
        // Given an undone, a refused, an imported and a flagged Import, in that order
        val account = accounts.storeAccount()
        imports.undo(imports.storeImport(account, COFFEE).undone())
        imports.storeRefusedImport(account)
        imports.storeImport(account, COFFEE)
        imports.storeImport(account, INTEREST)

        // When the Imports screen lists them, newest first
        val history = history()

        // Then only the flagged and the imported one can be undone
        val own = "$[?(@.account.id == ${account.id})]"
        history.extractingPath("$own.status").isEqualTo(listOf("FLAGGED", "IMPORTED", "REFUSED", "UNDONE"))
        history.extractingPath("$own.undoable").isEqualTo(listOf(true, true, false, false))
    }

    @Test
    fun `an Import that added nothing can be undone, and the Account still holds what it held`() {
        // Given an Import that skipped its one row, as an earlier one had added it
        val account = accounts.storeAccount()
        imports.storeImport(account, COFFEE)
        val nothingAdded = imports.storeImport(account, COFFEE)

        // When the user undoes it
        val result = undo(nothingAdded.id)

        // Then it is undone, and the earlier Import's row is still there
        assertThat(result).hasStatusOk()
        assertThat(result).bodyJson().isLenientlyEqualTo("""{"added":0,"skipped":1,"status":"UNDONE"}""")
        assertThat(imports.held(account.id).map { it.transaction }).containsExactly(COFFEE)
    }

    @Test
    fun `undoing an Import removes rows a later file held too, until that file is imported again`() {
        // Given an Import of a coffee, and a later one that skipped the coffee and added a book
        val account = accounts.storeAccount()
        val first = imports.storeImport(account, COFFEE)
        imports.storeImport(account, BOOK, COFFEE)

        // When the user undoes the first
        undo(first.id)

        // Then the Account holds the book alone
        assertThat(imports.held(account.id).map { it.transaction }).containsExactly(BOOK)
        // and importing the later file again adds the coffee back, skipping the book
        val again = imports.storeImport(account, BOOK, COFFEE)
        assertThat(again).extracting("added", "skipped").containsExactly(1, 1)
        assertThat(imports.held(account.id).map { it.transaction }).containsExactly(COFFEE, BOOK)
    }

    @Test
    fun `an undo leaves another Import's flag, and a file imported after it reconciles with what is then held`() {
        // Given a coffee, another Account's row imported by mistake, and a book flagged because of it
        val account = accounts.storeAccount()
        imports.storeImport(account, COFFEE)
        val mistake = imports.storeImport(account, INTEREST)
        val flagged = imports.storeImport(account, BOOK)
        assertThat(flagged.status).isEqualTo(ImportStatus.FLAGGED)

        // When the user undoes the mistake, and then imports a later file that follows on from the book
        undo(mistake.id)
        val next = imports.storeImport(account, LUNCH)

        // Then the book's Import is still flagged for the same reason, and the later one isn't
        assertThat(imports.newestFirst().single { it.id == flagged.id }).isEqualTo(flagged)
        assertThat(next.status).isEqualTo(ImportStatus.IMPORTED)
    }

    @Test
    fun `an Import undone several times at once is undone once, and the others are conflicts`() {
        // Given an Import with enough rows for its undos to overlap
        val account = accounts.storeAccount()
        val rows = Array(500) { importedTransaction(LocalDate.of(2026, 12, 1), cents = -450, "Coffee $it") }
        val import = imports.storeImport(account, *rows)

        // When four callers undo it at once
        val together = CyclicBarrier(4)
        val results = Executors.newFixedThreadPool(4).use { callers ->
            val send = Callable {
                together.await()
                undo(import.id).response.status
            }
            callers.invokeAll(List(4) { send }).map { it.get() }
        }

        // Then one undid it, and the others were told it is already undone
        assertThat(results).containsExactlyInAnyOrder(200, 409, 409, 409)
    }

    @Test
    @ExtendWith(OutputCaptureExtension::class)
    fun `the log records an undo with its Import and how many rows it removed, and never a description`(
        output: CapturedOutput,
    ) {
        // Given an Import of a coffee and a book
        val account = accounts.storeAccount()
        val import = imports.storeImport(account, BOOK, COFFEE)

        // When the user undoes it
        undo(import.id)

        // Then one line names the Import, its Account and the two rows removed
        assertThat(output.out.lines().filter { "Undo of import ${import.id}:" in it }).singleElement().asString()
            .contains("account=${account.id}", "removed=2")
        // and nothing logged holds a description
        assertThat(output.all).doesNotContain("Coffee Corner", "Book Shop")
    }

    /** Cancels each statement on this database that waits for a lock, and says whether there was one. */
    private fun cancelWaiting(): Boolean {
        val pid = DSL.field(DSL.name("pid"), Int::class.java)
        return dsl.select(DSL.function("pg_cancel_backend", Boolean::class.java, pid))
            .from(DSL.table(DSL.name("pg_stat_activity")))
            .where(DSL.field(DSL.name("wait_event_type"), String::class.java).eq("Lock"))
            .and(DSL.field(DSL.name("datname"), String::class.java).eq(DSL.currentCatalog()))
            .fetch().isNotEmpty
    }

    /** The Imports list, as the Imports screen reads it. */
    private fun history() = assertThat(mvc.get().uri("/api/imports").with(localCaller()).exchange()).bodyJson()

    private fun undo(id: Long) = mvc.post().uri("/api/imports/$id/undo").with(localCaller()).exchange()

    private companion object {
        val COFFEE = importedTransaction(LocalDate.of(2026, 12, 1), cents = -450, balance = 9_550)
        val BOOK = importedTransaction(LocalDate.of(2026, 12, 2), cents = -2_000, "Book Shop", balance = 7_550)
        val LUNCH = importedTransaction(LocalDate.of(2026, 12, 7), cents = -1_000, "Lunch", balance = 6_550)

        /** A row of another Account's, whose balance is nowhere near what the coffee left. */
        val INTEREST = importedTransaction(LocalDate.of(2026, 12, 5), cents = 1_200, "Interest", balance = 801_200)
    }
}
