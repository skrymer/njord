package io.github.skrymer.njord.accounts.api

import com.jayway.jsonpath.JsonPath
import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.assertj.MockMvcTester
import java.time.LocalDate
import java.util.UUID

/** Importing a file into an Account, `POST /api/accounts/{id}/imports`, which the import dialog calls. */
@SpringBootTest
@AutoConfigureMockMvc
class ImportControllerTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Autowired
    lateinit var imports: ImportRepository

    @Test
    fun `importing a well-formed CommBank file into an Account says it was imported and how many rows it added`() {
        // Given a CommBank Account, and a made-up export with two rows
        val account = createAccount("Everyday ${UUID.randomUUID()}")
        val file = MockMultipartFile("file", "everyday.csv", "text/csv", COMMBANK_FILE.toByteArray())

        // When the user imports the file into it
        val result = mvc.post().uri("/api/accounts/$account/imports").with(localCaller())
            .multipart().file(file)
            .exchange()

        // Then the Import is imported, with both rows added
        assertThat(result).hasStatus(201)
        assertThat(result).bodyJson().isLenientlyEqualTo(
            """{"fileName":"everyday.csv","account":{"id":$account},"added":2,"status":"IMPORTED"}""",
        )
    }

    @Test
    fun `an Import stores its Imported transactions against the Account, with date, description, amount and balance`() {
        // Given a CommBank Account
        val account = createAccount("Everyday ${UUID.randomUUID()}")

        // When the user imports the made-up export into it
        mvc.post().uri("/api/accounts/$account/imports").with(localCaller())
            .multipart().file(MockMultipartFile("file", "everyday.csv", "text/csv", COMMBANK_FILE.toByteArray()))
            .exchange()

        // Then the Account holds both rows as the file reported them, in cents
        // (no endpoint lists an Account's transactions yet, so they are read through the repository)
        assertThat(imports.transactionsOf(account)).containsExactlyInAnyOrder(
            ImportedTransaction(LocalDate.of(2026, 12, 3), "Salary Acme Pty", Cents(250_000), Cents(312_045)),
            ImportedTransaction(LocalDate.of(2026, 12, 1), "Coffee Corner", Cents(-450), Cents(62_045)),
        )
    }

    @Test
    fun `the Imports list holds each Import, newest first, with its time, file, Account, rows added and status`() {
        // Given two files imported one after the other into an Account
        val name = "Everyday ${UUID.randomUUID()}"
        val account = createAccount(name)
        val older = "older-${UUID.randomUUID()}.csv"
        val newer = "newer-${UUID.randomUUID()}.csv"
        for (fileName in listOf(older, newer)) {
            mvc.post().uri("/api/accounts/$account/imports").with(localCaller())
                .multipart().file(MockMultipartFile("file", fileName, "text/csv", COMMBANK_FILE.toByteArray()))
                .exchange()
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
    @ExtendWith(OutputCaptureExtension::class)
    fun `the log records each Import's Institution, row counts and duration, and never a description or amount`(
        output: CapturedOutput,
    ) {
        // Given a CommBank Account
        val account = createAccount("Everyday ${UUID.randomUUID()}")

        // When the user imports the made-up export into it
        mvc.post().uri("/api/accounts/$account/imports").with(localCaller())
            .multipart().file(MockMultipartFile("file", "everyday.csv", "text/csv", COMMBANK_FILE.toByteArray()))
            .exchange()

        // Then one line names the Institution, the rows read and added, and how long it took
        assertThat(output.out.lines().filter { "Import into account $account" in it }).singleElement().asString()
            .contains("institution=COMMBANK", "rows=2", "added=2").containsPattern("durationMs=\\d+")
        // and nothing logged holds a description or an amount from the file
        assertThat(output.all).doesNotContain("Salary Acme Pty", "Coffee Corner", "2500.00", "-4.50", "3120.45")
    }

    private fun createAccount(name: String): Long {
        val created = mvc.post().uri("/api/accounts").with(localCaller())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"name":"$name","institution":"COMMBANK"}""")
            .exchange()
        return JsonPath.read<Number>(created.response.contentAsString, "$.id").toLong()
    }

    private companion object {
        val COMMBANK_FILE = """
            "Transaction Date","Description","Amount","Balance"
            "03/12/2026","Salary Acme Pty","2500.00","3120.45"
            "01/12/2026","Coffee Corner","-4.50","620.45"
        """.trimIndent()
    }
}
