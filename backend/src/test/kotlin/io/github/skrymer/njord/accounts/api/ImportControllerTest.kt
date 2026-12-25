package io.github.skrymer.njord.accounts.api

import com.jayway.jsonpath.JsonPath
import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.jooq.tables.references.IMPORT
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.localapi.localCaller
import org.jooq.DSLContext
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.assertj.MockMvcTester
import java.time.LocalDate
import java.util.concurrent.Callable
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors

/** Importing a file into an Account, `POST /api/accounts/{id}/imports`, which the import dialog calls. */
@SpringBootTest
@AutoConfigureMockMvc
class ImportControllerTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Autowired
    lateinit var dsl: DSLContext

    @Autowired
    lateinit var accounts: AccountRepository

    @Test
    fun `importing a well-formed CommBank file into an Account says it was imported and how many rows it added`() {
        // Given a CommBank Account, and a made-up export with two rows
        val account = accounts.storeAccount().id

        // When the user imports the file into it
        val result = importFile(account)

        // Then the Import is imported, with both rows added
        assertThat(result).hasStatus(201)
        assertThat(result).bodyJson().isLenientlyEqualTo(
            """{"fileName":"everyday.csv","account":{"id":$account},"added":2,"status":"IMPORTED"}""",
        )
    }

    @Test
    fun `an Import stores its Imported transactions against the Account, with date, description, amount and balance`() {
        // Given a CommBank Account
        val account = accounts.storeAccount().id

        // When the user imports the made-up export into it
        importFile(account)

        // Then the Account holds both rows as the file reported them, in cents
        // (no endpoint lists an Account's transactions yet, so they are read from the database)
        val stored = dsl.selectFrom(IMPORTED_TRANSACTION).where(IMPORTED_TRANSACTION.ACCOUNT_ID.eq(account))
            .fetch { ImportedTransaction(it.date, it.description, Cents(it.amount), Cents(it.balance)) }
        assertThat(stored).containsExactlyInAnyOrder(
            ImportedTransaction(LocalDate.of(2026, 12, 3), "Salary Acme Pty", Cents(250_000), Cents(312_045)),
            ImportedTransaction(LocalDate.of(2026, 12, 1), "Coffee Corner", Cents(-450), Cents(62_045)),
        )
    }

    @Test
    fun `the Imports list holds each Import, newest first, with its time, file, Account, row counts and status`() {
        // Given two files of the same rows imported one after the other into an Account
        val (account, name) = accounts.storeAccount().let { it.id to it.name }
        val older = "older.csv"
        val newer = "newer.csv"
        for (fileName in listOf(older, newer)) {
            importFile(account, fileName)
        }

        // When the Imports screen lists them
        val result = mvc.get().uri("/api/imports").with(localCaller()).exchange()

        // Then the newer comes first, each with its time, file, Account, rows added, rows skipped and status
        assertThat(result).hasStatusOk()
        val json = assertThat(result).bodyJson()
        json.extractingPath("$[?(@.account.id == $account)].fileName").isEqualTo(listOf(newer, older))
        json.extractingPath("$[?(@.account.id == $account)].account.name").isEqualTo(listOf(name, name))
        json.extractingPath("$[?(@.account.id == $account)].added").isEqualTo(listOf(0, 2))
        json.extractingPath("$[?(@.account.id == $account)].skipped").isEqualTo(listOf(2, 0))
        json.extractingPath("$[?(@.account.id == $account)].status").isEqualTo(listOf("IMPORTED", "IMPORTED"))
        json.extractingPath("$[?(@.account.id == $account)].importedAt").asArray().hasSize(2)
    }

    @Test
    fun `the Imports list holds a refused Import's reason, and null as an imported one's`() {
        // Given a well-formed file and another bank's export, imported into an Account
        val account = accounts.storeAccount().id
        importFile(account, "everyday.csv")
        importFile(account, "other-bank.csv", content = OTHER_BANK_FILE)

        // When the Imports screen lists them
        val result = mvc.get().uri("/api/imports").with(localCaller()).exchange()

        // Then the refused one has the Importer's reason, and the imported one an explicit null
        val json = assertThat(result).bodyJson()
        json.extractingPath("$[?(@.account.id == $account)].status").isEqualTo(listOf("REFUSED", "IMPORTED"))
        json.extractingPath("$[?(@.account.id == $account)].reason").isEqualTo(
            listOf(OTHER_BANK_REASON, null),
        )
    }

    @Test
    fun `an imported Import carries the id the Imports list holds for it, its own and no other Import's`() {
        // Given two files imported into an Account
        val account = accounts.storeAccount().id
        val first = JsonPath.read<Number>(importFile(account, "first.csv").response.contentAsString, "$.id").toLong()
        val second = JsonPath.read<Number>(importFile(account, "second.csv").response.contentAsString, "$.id").toLong()

        // When the Imports screen lists them
        val result = mvc.get().uri("/api/imports").with(localCaller()).exchange()

        // Then each Import's id is the one the list holds for its file, and the two differ
        assertThat(second).isNotEqualTo(first)
        val json = assertThat(result).bodyJson()
        json.extractingPath("$[?(@.account.id == $account)].id").isEqualTo(listOf(second.toInt(), first.toInt()))
        json.extractingPath("$[?(@.account.id == $account)].fileName").isEqualTo(listOf("second.csv", "first.csv"))
    }

    @Test
    fun `importing into an Account that doesn't exist is refused as not found, naming the Account`() {
        // Given an Account id no Account has
        val missing = Long.MAX_VALUE

        // When the user imports a file into it
        val result = importFile(missing)

        // Then it is refused as not found, and the refusal names the Account
        assertThat(result).hasStatus(404)
        assertThat(result).bodyJson().extractingPath("$.detail").isEqualTo("No Account $missing")
    }

    @Test
    @ExtendWith(OutputCaptureExtension::class)
    fun `the log records each Import's Institution, row counts and duration, and never a description or amount`(
        output: CapturedOutput,
    ) {
        // Given a CommBank Account
        val account = accounts.storeAccount().id

        // When the user imports the made-up export into it
        importFile(account)

        // Then one line names the Institution, the rows read and added, and how long it took
        val line = output.out.lines().single { "Import into account $account" in it }
        assertThat(line).contains("institution=COMMBANK", "rows=2", "added=2")
        // the duration is the Import's own, well under the minute the test takes, never a clock reading
        val durationMs = checkNotNull(Regex("durationMs=(\\d+)").find(line)).groupValues[1].toLong()
        assertThat(durationMs).isBetween(0, 60_000)
        // and nothing logged holds a description or an amount from the file
        assertThat(output.all).doesNotContain("Salary Acme Pty", "Coffee Corner", "2500.00", "-4.50", "3120.45")
    }

    @Test
    @ExtendWith(OutputCaptureExtension::class)
    fun `the log of a re-import counts the rows read apart from the rows added`(output: CapturedOutput) {
        // Given a CommBank Account the made-up export was imported into
        val account = accounts.storeAccount().id
        importFile(account)

        // When the user imports the same file again
        importFile(account)

        // Then its line says two rows were read and none added
        val line = output.out.lines().last { "Import into account $account" in it }
        assertThat(line).contains("rows=2", "added=0")
    }

    @Test
    fun `one row the Importer can't read refuses the whole file, and none of its rows are added`() {
        // Given a CommBank Account, and a made-up export whose second row has a date no calendar has
        val account = accounts.storeAccount().id
        val file = COMMBANK_FILE.replace("01/12/2026", "32/12/2026")

        // When the user imports it
        val result = importFile(account, content = file)

        // Then the Import is refused at that row, and the readable first row isn't added either
        assertThat(result).hasStatus(201)
        assertThat(result).bodyJson().isLenientlyEqualTo("""{"added":0,"status":"REFUSED"}""")
        // the Importer's own tests pin the reason's wording; here it only has to name the row
        assertThat(result).bodyJson().extractingPath("$.reason").asString().startsWith("Row 3")
        assertThat(dsl.fetchCount(IMPORTED_TRANSACTION, IMPORTED_TRANSACTION.ACCOUNT_ID.eq(account))).isZero()
    }

    @Test
    @ExtendWith(OutputCaptureExtension::class)
    fun `the log of a refused Import names the row and field it was refused at, and never the value`(
        output: CapturedOutput,
    ) {
        // Given a CommBank Account, and a made-up export whose second row has an amount that isn't a number
        val account = accounts.storeAccount().id
        val file = COMMBANK_FILE.replace("\"-4.50\"", "\"-4.5O\"")

        // When the user imports it
        importFile(account, content = file)

        // Then the Import's line says it was refused at row 3's Amount
        val line = output.out.lines().single { "Import into account $account" in it }
        assertThat(line).contains("status=REFUSED", "refusedAt=row 3, Amount")
        // and nothing logged holds the value or anything else from the file
        assertThat(output.all).doesNotContain("-4.5O", "Coffee Corner", "Salary Acme Pty")
    }

    @Test
    fun `a file whose header isn't CommBank's is created as a refused Import, with the reason and nothing added`() {
        // Given a CommBank Account, and another bank's export
        val account = accounts.storeAccount().id

        // When the user imports it
        val result = importFile(account, content = OTHER_BANK_FILE)

        // Then the Import is created, refused, with the reason the Importer gave and no rows added
        assertThat(result).hasStatus(201)
        assertThat(result).bodyJson().isLenientlyEqualTo(
            """
            {"fileName":"everyday.csv","account":{"id":$account},"added":0,"status":"REFUSED"}
            """.trimIndent(),
        )
        assertThat(result).bodyJson().extractingPath("$.reason").asString().startsWith("Row 1")
        assertThat(dsl.fetchCount(IMPORTED_TRANSACTION, IMPORTED_TRANSACTION.ACCOUNT_ID.eq(account))).isZero()
    }

    @Test
    fun `a refused Import keeps the file it refused, byte for byte`() {
        // Given a CommBank Account, and another bank's export
        val account = accounts.storeAccount().id

        // When the user imports it, and it is refused
        val result = importFile(account, content = OTHER_BANK_FILE)
        val id = JsonPath.read<Number>(result.response.contentAsString, "$.id").toLong()

        // Then the Import holds the file as it was sent
        val kept = dsl.select(IMPORT.FILE).from(IMPORT).where(IMPORT.ID.eq(id)).fetchSingle(IMPORT.FILE)
        assertThat(kept).isEqualTo(OTHER_BANK_FILE.toByteArray())
    }

    @Test
    fun `a file with CommBank's header and no rows is imported, adding nothing, not refused`() {
        // Given a CommBank Account, and an export of a month with no transactions
        val account = accounts.storeAccount().id
        val file = COMMBANK_FILE.lines().first()

        // When the user imports it
        val result = importFile(account, content = file)

        // Then the Import is imported with no rows added, and no reason
        assertThat(result).hasStatus(201)
        assertThat(result).bodyJson().isLenientlyEqualTo("""{"added":0,"status":"IMPORTED","reason":null}""")
    }

    @Test
    fun `a file sent without its name is refused, saying it needs one`() {
        // Given a CommBank Account
        val account = accounts.storeAccount().id

        // When a caller sends the export with no file name
        val result = mvc.post().uri("/api/accounts/$account/imports").with(localCaller())
            .multipart().file(MockMultipartFile("file", "", "text/csv", COMMBANK_FILE.toByteArray()))
            .exchange()

        // Then it is refused as a bad request, saying why
        assertThat(result).hasStatus(400)
        assertThat(result).bodyJson().extractingPath("$.detail").isEqualTo("An Import needs the file's name")
    }

    @Test
    fun `importing the same file twice into an Account adds its rows once, and the second skips every row`() {
        // Given a CommBank Account the made-up export was imported into
        val account = accounts.storeAccount().id
        importFile(account)

        // When the user imports the same file again
        val result = importFile(account)

        // Then the second Import added nothing and skipped both rows, and the Account holds each row once
        assertThat(result).hasStatus(201)
        assertThat(result).bodyJson().isLenientlyEqualTo("""{"added":0,"skipped":2,"status":"IMPORTED"}""")
        assertThat(dsl.fetchCount(IMPORTED_TRANSACTION, IMPORTED_TRANSACTION.ACCOUNT_ID.eq(account))).isEqualTo(2)
    }

    @Test
    fun `a file overlapping an earlier one adds only the rows the Account doesn't hold, and skips the overlap`() {
        // Given a CommBank Account the made-up export was imported into, and a later export overlapping its newest row
        val account = accounts.storeAccount().id
        importFile(account)
        val later = """
            "Transaction Date","Description","Amount","Balance"
            "05/12/2026","Book Shop","-20.00","3100.45"
            "03/12/2026","Salary Acme Pty","2500.00","3120.45"
        """.trimIndent()

        // When the user imports the later export
        val result = importFile(account, content = later)

        // Then only the book is added, and the salary is skipped
        assertThat(result).bodyJson().isLenientlyEqualTo("""{"added":1,"skipped":1,"status":"IMPORTED"}""")
        assertThat(descriptionsIn(account)).containsExactlyInAnyOrder("Salary Acme Pty", "Coffee Corner", "Book Shop")
    }

    @Test
    fun `two identical rows in a file are both kept, and a re-import listing the day in another order adds neither`() {
        // Given a CommBank Account, and an export of a day with two identical coffees around a book
        val account = accounts.storeAccount().id
        val header = COMMBANK_FILE.lines().first()
        val day = listOf(
            header,
            """"01/12/2026","Coffee Corner","-4.50","71.00"""",
            """"01/12/2026","Book Shop","-20.00","75.50"""",
            """"01/12/2026","Coffee Corner","-4.50","95.50"""",
        )
        val reordered = listOf(
            header,
            """"01/12/2026","Book Shop","-20.00","71.00"""",
            """"01/12/2026","Coffee Corner","-4.50","91.00"""",
            """"01/12/2026","Coffee Corner","-4.50","95.50"""",
        )

        // When the user imports the day, and then an export listing it in another order, so with other balances
        val first = importFile(account, content = day.joinToString("\n"))
        val second = importFile(account, content = reordered.joinToString("\n"))

        // Then the first adds both coffees and the book, and the second adds nothing
        assertThat(first).bodyJson().isLenientlyEqualTo("""{"added":3,"skipped":0}""")
        assertThat(second).bodyJson().isLenientlyEqualTo("""{"added":0,"skipped":3,"status":"IMPORTED"}""")
        assertThat(descriptionsIn(account))
            .containsExactlyInAnyOrder("Coffee Corner", "Book Shop", "Coffee Corner")
    }

    @Test
    fun `a file of another Account is flagged, its reason naming both balances, and its rows are still added`() {
        // Given a CommBank Account the made-up export was imported into, up to a balance of 3120.45
        val account = accounts.storeAccount().id
        importFile(account)

        // When the user imports a Saver's export into it by mistake
        val result = importFile(account, content = SAVER_FILE)

        // Then the Import is flagged, naming the balance expected and the one reported, and its row is added
        assertThat(result).hasStatus(201)
        assertThat(result).bodyJson().isLenientlyEqualTo("""{"added":1,"skipped":0,"status":"FLAGGED"}""")
        assertThat(result).bodyJson().extractingPath("$.reason").asString().contains("3,132.45", "8,012.00")
        assertThat(descriptionsIn(account)).containsExactlyInAnyOrder("Salary Acme Pty", "Coffee Corner", "Interest")
    }

    @Test
    fun `an Account whose oldest day came in over two Imports still opens from the earlier one's oldest row`() {
        // Given a CommBank Account that started 1 December from 100.00, imported at midday and again that evening
        val account = accounts.storeAccount().id
        val header = COMMBANK_FILE.lines().first()
        val lunch = """"01/12/2026","Lunch","-10.00","90.00""""
        val dinner = """"01/12/2026","Dinner","-20.00","70.00""""
        importFile(account, content = listOf(header, lunch).joinToString("\n"))
        importFile(account, content = listOf(header, dinner, lunch).joinToString("\n"))

        // When the next day's export is imported
        val next = """"02/12/2026","Coffee Corner","-5.00","65.00""""
        val result = importFile(account, content = listOf(header, next).joinToString("\n"))

        // Then it reconciles
        assertThat(result).bodyJson().isLenientlyEqualTo("""{"added":1,"status":"IMPORTED","reason":null}""")
    }

    @Test
    @ExtendWith(OutputCaptureExtension::class)
    fun `the log of a flagged Import says it was flagged, and never either balance`(output: CapturedOutput) {
        // Given a CommBank Account the made-up export was imported into
        val account = accounts.storeAccount().id
        importFile(account)

        // When the user imports a Saver's export into it by mistake
        importFile(account, content = SAVER_FILE)

        // Then the Import's line says it was flagged, and nothing logged holds the reason's balances
        val line = output.out.lines().last { "Import into account $account" in it }
        assertThat(line).contains("status=FLAGGED")
        assertThat(output.all).doesNotContain("3,132.45", "8,012.00", "8012.00", "313245", "801200")
    }

    @Test
    fun `the Imports list holds a flagged Import as flagged, with the reason its outcome gave`() {
        // Given a Saver's export imported into the wrong Account
        val account = accounts.storeAccount().id
        importFile(account)
        val outcome = importFile(account, content = SAVER_FILE)
        val reason = JsonPath.read<String>(outcome.response.contentAsString, "$.reason")

        // When the Imports screen lists them
        val result = mvc.get().uri("/api/imports").with(localCaller()).exchange()

        // Then the flagged one comes first, with that reason
        val json = assertThat(result).bodyJson()
        json.extractingPath("$[?(@.account.id == $account)].status").isEqualTo(listOf("FLAGGED", "IMPORTED"))
        json.extractingPath("$[?(@.account.id == $account)].reason").isEqualTo(listOf(reason, null))
    }

    @Test
    fun `the same file imported into two Accounts is kept in both`() {
        // Given two CommBank Accounts, and the made-up export imported into the first
        val everyday = accounts.storeAccount("Everyday").id
        val saver = accounts.storeAccount("Saver").id
        importFile(everyday)

        // When the user imports the same file into the second
        val result = importFile(saver)

        // Then nothing is skipped, and each Account holds both rows
        assertThat(result).bodyJson().isLenientlyEqualTo("""{"added":2,"skipped":0}""")
        assertThat(descriptionsIn(everyday)).containsExactlyInAnyOrder("Salary Acme Pty", "Coffee Corner")
        assertThat(descriptionsIn(saver)).containsExactlyInAnyOrder("Salary Acme Pty", "Coffee Corner")
    }

    @Test
    fun `the same file sent several times at once into an Account is imported each time, its rows added once`() {
        // Given a CommBank Account, and a file long enough for its Imports to overlap
        val account = accounts.storeAccount().id
        val rows = (1..500).map { """"01/12/2026","Coffee $it","-4.50","620.45"""" }
        val file = (COMMBANK_FILE.lines().take(1) + rows).joinToString("\n")

        // When it is sent four times at once, as a dialog closed and reopened mid-import does
        val together = CyclicBarrier(4)
        val results = Executors.newFixedThreadPool(4).use { senders ->
            val send = Callable {
                together.await()
                importFile(account, content = file)
            }
            senders.invokeAll(List(4) { send }).map { it.get() }
        }

        // Then every Import is imported, one of them adding every row and the others skipping them all
        assertThat(results.map { it.response.status }).containsOnly(201)
        assertThat(results.map { JsonPath.read<Int>(it.response.contentAsString, "$.added") })
            .containsExactlyInAnyOrder(500, 0, 0, 0)
        assertThat(dsl.fetchCount(IMPORTED_TRANSACTION, IMPORTED_TRANSACTION.ACCOUNT_ID.eq(account))).isEqualTo(500)
    }

    /** The description of each Imported transaction the Account holds. */
    private fun descriptionsIn(account: Long): List<String> =
        dsl.selectFrom(IMPORTED_TRANSACTION).where(IMPORTED_TRANSACTION.ACCOUNT_ID.eq(account)).fetch { it.description }

    /** Imports [content], the made-up CommBank export unless given, into the Account, as the dialog sends it. */
    private fun importFile(account: Long, fileName: String = "everyday.csv", content: String = COMMBANK_FILE) =
        mvc.post().uri("/api/accounts/$account/imports").with(localCaller())
            .multipart().file(MockMultipartFile("file", fileName, "text/csv", content.toByteArray()))
            .exchange()

    private companion object {
        /** An export of another CommBank Account, whose balance is nowhere near the made-up export's. */
        val SAVER_FILE = """
            "Transaction Date","Description","Amount","Balance"
            "05/12/2026","Interest","12.00","8012.00"
        """.trimIndent()

        /** Another bank's export, with a row CommBank's layout would read. */
        val OTHER_BANK_FILE = """
            "Date","Memo","Debit","Total"
            "03/12/2026","Salary Acme Pty","2500.00","3120.45"
        """.trimIndent()

        const val OTHER_BANK_REASON = """Row 1: the header ""Date","Memo","Debit","Total"" isn't CommBank's"""

        val COMMBANK_FILE = """
            "Transaction Date","Description","Amount","Balance"
            "03/12/2026","Salary Acme Pty","2500.00","3120.45"
            "01/12/2026","Coffee Corner","-4.50","620.45"
        """.trimIndent()
    }
}
