package io.github.skrymer.njord.budgeting.api

import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.localapi.TEST_UI_TOKEN
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.TestInstance
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.web.server.LocalServerPort
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.LocalDate
import kotlin.math.ceil

/**
 * The Money in & out screen's endpoints against ADR 0001's latency targets, at the backend over its socket: p95
 * under 200 ms and p99 under 500 ms over ten years of made-up data, 3 Accounts of 5,000 Imported transactions a year.
 * It runs in `performanceTest`, on a database of its own, never in the fast suite.
 */
@Tag("performance")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class MoneyInOutLatencyTest {
    @LocalServerPort
    var port = 0

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    private val http = HttpClient.newHttpClient()

    @BeforeAll
    fun `ten years of made-up data`() {
        repeat(ACCOUNTS) {
            val account = accounts.storeAccount()
            for (year in LAST_YEAR - YEARS + 1..LAST_YEAR) {
                val first = LocalDate.of(year, 1, 1)
                val days = first.lengthOfYear()
                val rows = (0 until ROWS_A_YEAR).map { row ->
                    val cents = if (row % 10 == 0) 250_000L else -(row % 9_000 + 100L)
                    importedTransaction(first.plusDays((row.toLong() * days) / ROWS_A_YEAR), cents)
                }
                imports.storeImport(account, *rows.toTypedArray())
            }
        }
    }

    @Test
    fun `the last 12 months answer at p95 under 200 ms and p99 under 500 ms`() {
        // Given ten years of data, and a warmed-up backend
        // When the summary is asked for over and over
        val timings = timed("/api/money-in-out?today=2026-12-20")

        // Then it meets ADR 0001's dashboard targets
        assertThat(percentile(timings, P95)).describedAs("p95 of %s", summary(timings)).isLessThan(P95_TARGET_MS)
        assertThat(percentile(timings, P99)).describedAs("p99 of %s", summary(timings)).isLessThan(P99_TARGET_MS)
    }

    @Test
    fun `a month's transactions answer at p95 under 200 ms and p99 under 500 ms`() {
        // Given ten years of data, and a warmed-up backend
        // When a month's transactions are asked for over and over
        val timings = timed("/api/money-in-out/transactions?month=2026-12")

        // Then it meets ADR 0001's dashboard targets
        assertThat(percentile(timings, P95)).describedAs("p95 of %s", summary(timings)).isLessThan(P95_TARGET_MS)
        assertThat(percentile(timings, P99)).describedAs("p99 of %s", summary(timings)).isLessThan(P99_TARGET_MS)
    }

    /** Each call's time in milliseconds, after the warm-up calls, which aren't counted. */
    private fun timed(path: String): List<Double> {
        val request = HttpRequest.newBuilder(URI("http://127.0.0.1:$port$path"))
            .header("Authorization", "Bearer $TEST_UI_TOKEN")
            .build()
        repeat(WARM_UP) { check(http.send(request, HttpResponse.BodyHandlers.ofString()).statusCode() == OK) }
        return (1..SAMPLES).map {
            val started = System.nanoTime()
            val status = http.send(request, HttpResponse.BodyHandlers.ofString()).statusCode()
            val millis = (System.nanoTime() - started) / NANOS_PER_MILLI
            check(status == OK) { "$path answered $status" }
            millis
        }.also { println("$path: ${summary(it)}") }
    }

    /** The nearest-rank percentile: the smallest timing at least [fraction] of the timings are within. */
    private fun percentile(timings: List<Double>, fraction: Double): Double =
        timings.sorted()[ceil(fraction * timings.size).toInt() - 1]

    private fun summary(timings: List<Double>) =
        "%d calls: median %.1f ms, p95 %.1f ms, p99 %.1f ms, max %.1f ms".format(
            timings.size,
            percentile(timings, MEDIAN),
            percentile(timings, P95),
            percentile(timings, P99),
            timings.max(),
        )

    private companion object {
        const val ACCOUNTS = 3
        const val YEARS = 10
        const val LAST_YEAR = 2026
        const val ROWS_A_YEAR = 5_000
        const val WARM_UP = 20
        const val SAMPLES = 200
        const val OK = 200
        const val NANOS_PER_MILLI = 1_000_000.0
        const val MEDIAN = 0.5
        const val P95 = 0.95
        const val P99 = 0.99
        const val P95_TARGET_MS = 200.0
        const val P99_TARGET_MS = 500.0
    }
}
