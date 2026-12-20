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
    fun `the Imports list holds each Import, newest first, with its time, file, Account, rows added and status`() {
        // Given two files imported one after the other into an Account
        val (account, name) = accounts.storeAccount().let { it.id to it.name }
        val older = "older.csv"
        val newer = "newer.csv"
        for (fileName in listOf(older, newer)) {
            importFile(account, fileName)
        }

        // When the Imports screen lists them
        val result = mvc.get().uri("/api/imports").with(localCaller()).exchange()

        // Then the newer comes first, each with its time, file, Account, rows added and status
        assertThat(result).hasStatusOk()
        val json = assertThat(result).bodyJson()
        json.extractingPath("$[?(@.account.id == $account)].fileName").isEqualTo(listOf(newer, older))
        json.extractingPath("$[?(@.account.id == $account)].account.name").isEqualTo(listOf(name, name))
        json.extractingPath("$[?(@.account.id == $account)].added").isEqualTo(listOf(2, 2))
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

    /** Imports [content], the made-up CommBank export unless given, into the Account, as the dialog sends it. */
    private fun importFile(account: Long, fileName: String = "everyday.csv", content: String = COMMBANK_FILE) =
        mvc.post().uri("/api/accounts/$account/imports").with(localCaller())
            .multipart().file(MockMultipartFile("file", fileName, "text/csv", content.toByteArray()))
            .exchange()

    private companion object {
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
