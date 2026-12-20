package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.jooq.tables.references.IMPORT
import io.github.skrymer.njord.localapi.TEST_UI_TOKEN
import org.assertj.core.api.Assertions.assertThat
import org.jooq.DSLContext
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.web.server.LocalServerPort
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse

/**
 * The size of file an Import takes, over the backend's socket: MockMvc hands the controller its file
 * without the multipart parsing that enforces the limit.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ImportSizeLimitTest {
    @LocalServerPort
    var port = 0

    @Autowired
    lateinit var dsl: DSLContext

    @Autowired
    lateinit var accounts: AccountRepository

    @Test
    fun `a file over 10 MB is refused as too large, naming the limit, and no Import is recorded`() {
        // Given a CommBank Account, and a file one byte over 10 MB
        val account = accounts.storeAccount().id
        val file = ByteArray(TEN_MB + 1) { 'x'.code.toByte() }

        // When the user imports it
        val response = importFile(account, file)

        // Then it is refused as too large, saying what an Import takes, and nothing is recorded
        assertThat(response.statusCode()).isEqualTo(413)
        assertThat(response.body()).contains(""""detail":"The file is larger than the 10 MB an Import takes"""")
        assertThat(dsl.fetchCount(IMPORT, IMPORT.ACCOUNT_ID.eq(account))).isZero()
    }

    @Test
    fun `a file far over 10 MB gets the same answer, not a dropped connection`() {
        // Given a CommBank Account, and a file of 25 MB
        val account = accounts.storeAccount().id
        val file = ByteArray(25 * 1024 * 1024) { 'x'.code.toByte() }

        // When the user imports it
        val status = runCatching { importFile(account, file).statusCode() }

        // Then the whole answer arrives: refused as too large
        assertThat(status.getOrElse { it.toString() }).isEqualTo(413)
    }

    @Test
    fun `a file under 10 MB whose request is over 10 MB is refused as too large, and no Import is recorded`() {
        // Given a CommBank Account, and a file whose multipart request is one byte over 10 MB
        val account = accounts.storeAccount().id
        val file = ByteArray(TEN_MB - FRAMING + 1) { 'x'.code.toByte() }

        // When the user imports it
        val response = importFile(account, file)

        // Then it is refused as too large, with the same reason naming the limit, and nothing is recorded
        assertThat(response.statusCode()).isEqualTo(413)
        assertThat(response.body()).contains(""""detail":"The file is larger than the 10 MB an Import takes"""")
        assertThat(dsl.fetchCount(IMPORT, IMPORT.ACCOUNT_ID.eq(account))).isZero()
    }

    @Test
    fun `a file whose request is exactly 10 MB is taken, and its Import recorded`() {
        // Given a CommBank Account, and a file whose multipart request is exactly 10 MB, which isn't CommBank's
        val account = accounts.storeAccount().id
        val file = ByteArray(TEN_MB - FRAMING) { 'x'.code.toByte() }

        // When the user imports it
        val response = importFile(account, file)

        // Then its Import is created, refused by the Importer rather than for its size
        assertThat(response.statusCode()).isEqualTo(201)
        assertThat(dsl.fetchCount(IMPORT, IMPORT.ACCOUNT_ID.eq(account))).isOne()
    }

    /** Posts [file] as the dialog does, as multipart form data with the UI's token. */
    private fun importFile(account: Long, file: ByteArray): HttpResponse<String> {
        val request = HttpRequest.newBuilder(URI("http://127.0.0.1:$port/api/accounts/$account/imports"))
            .header("Authorization", "Bearer $TEST_UI_TOKEN")
            .header("Content-Type", "multipart/form-data; boundary=$BOUNDARY")
            .POST(HttpRequest.BodyPublishers.ofByteArray(multipartBody(file)))
            .build()
        return HttpClient.newHttpClient().use { it.send(request, HttpResponse.BodyHandlers.ofString()) }
    }

    private companion object {
        const val TEN_MB = 10 * 1024 * 1024
        const val BOUNDARY = "njord-test-boundary"

        /** Multipart's line break. */
        const val CRLF = "\r\n"

        /** [file] as the request body's one multipart part. */
        fun multipartBody(file: ByteArray): ByteArray {
            val head = listOf(
                "--$BOUNDARY",
                """Content-Disposition: form-data; name="file"; filename="big.csv"""",
                "Content-Type: text/csv",
                "",
                "",
            ).joinToString(CRLF)
            return head.toByteArray() + file + "$CRLF--$BOUNDARY--$CRLF".toByteArray()
        }

        /** The bytes a request adds around its file. */
        val FRAMING = multipartBody(ByteArray(0)).size
    }
}
