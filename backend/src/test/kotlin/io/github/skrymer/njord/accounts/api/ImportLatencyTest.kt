package io.github.skrymer.njord.accounts.api

import com.jayway.jsonpath.JsonPath
import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.assertj.MockMvcTester
import java.time.Duration
import java.time.LocalDate
import java.time.format.DateTimeFormatter

/**
 * An Import against ADR 0001's target: a year's file, 5,000 rows, in under 5 s, into an Account that already holds
 * ten years of them. It runs in `performanceTest`, on a database of its own, never in the fast suite.
 */
@Tag("performance")
@SpringBootTest
@AutoConfigureMockMvc
class ImportLatencyTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    @Test
    fun `a file of 5,000 rows imports in under 5 s, new or already imported, into an Account with ten years of them`() {
        // Given an Account that holds ten years of transactions, and the next year's file
        val account = accounts.storeAccount()
        for (year in 2016..2025) {
            val rows = days(year).map { importedTransaction(it, cents = -450) }
            imports.storeImport(account, *rows.toTypedArray())
        }
        val file = days(2026).joinToString("\n", prefix = "$HEADER\n") {
            """"${it.format(DAY)}","Coffee Corner","-4.50","620.45""""
        }

        // When the file is imported, and then imported again
        val (added, adding) = timed { importFile(account, file) }
        val (skipped, skipping) = timed { importFile(account, file) }

        // Then each takes under 5 s, the first adding every row and the second skipping them all
        assertThat(JsonPath.read<Int>(added, "$.added")).isEqualTo(ROWS_A_YEAR)
        assertThat(JsonPath.read<Int>(skipped, "$.skipped")).isEqualTo(ROWS_A_YEAR)
        assertThat(adding).isLessThan(TARGET)
        assertThat(skipping).isLessThan(TARGET)
    }

    /** A date for each of a year's rows, spread over it, so each day has many identical ones. */
    private fun days(year: Int): List<LocalDate> {
        val first = LocalDate.of(year, 1, 1)
        return (0 until ROWS_A_YEAR).map { first.plusDays((it.toLong() * first.lengthOfYear()) / ROWS_A_YEAR) }
    }

    private fun importFile(account: Account, content: String): String =
        mvc.post().uri("/api/accounts/${account.id}/imports").with(localCaller())
            .multipart().file(MockMultipartFile("file", "year.csv", "text/csv", content.toByteArray()))
            .exchange().response.contentAsString

    private fun timed(call: () -> String): Pair<String, Duration> {
        val started = System.nanoTime()
        val answer = call()
        return (answer to Duration.ofNanos(System.nanoTime() - started)).also { println("Imported in ${it.second}") }
    }

    private companion object {
        const val HEADER = """"Transaction Date","Description","Amount","Balance""""
        const val ROWS_A_YEAR = 5_000
        val DAY: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/uuuu")
        val TARGET: Duration = Duration.ofSeconds(5)
    }
}
