package io.github.skrymer.njord.budgeting.api

import io.github.skrymer.njord.accounts.ROWS_A_YEAR
import io.github.skrymer.njord.accounts.datesOver
import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.AmbiguousTransfers
import io.github.skrymer.njord.accounts.domain.Transfer
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.pairBetween
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.service.TransferRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.accounts.transferCents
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
 * under 200 ms and p99 under 500 ms over ten years of made-up data, 3 Accounts of 5,000 Imported transactions a year,
 * 500 of them a year paired Transfers between two of the Accounts, and each month one amount left to pair by hand and
 * one rejected match.
 * It runs in `performanceTest`, on a database of its own, and in `test` only with `-PwithPerformance`.
 */
@Tag("performance")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = ["app.data-dir=\${test.data-dir:build/test-data/default}/money-in-out-latency"],
)
class MoneyInOutLatencyTest {
    @LocalServerPort
    var port = 0

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    @Autowired
    lateinit var transfers: TransferRepository

    private val http = HttpClient.newHttpClient()

    @BeforeAll
    fun `ten years of made-up data`() {
        val before = transfers.unpaired().size
        check(before == 0) {
            "The database already holds $before unpaired transactions, which each read would go over. After a run " +
                "outside Gradle, delete build/test-data/default/money-in-out-latency"
        }
        val (everyday, saver, other) = List(ACCOUNTS) { accounts.storeAccount() }
        for (year in LAST_YEAR - YEARS + 1..LAST_YEAR) {
            storeYear(everyday, year) { row -> transferCents(row)?.let { -it } }
            storeYear(saver, year) { row -> transferCents(row) }
            storeYear(other, year) { null }
        }
        transfers.pairBetween(everyday, saver)
        val unpaired = transfers.unpaired().count { it.account == everyday }
        check(unpaired == YEARS * ROWS_A_YEAR * 9 / 10) { "$unpaired of Everyday's transactions are unpaired" }
        storeToPairByHand(everyday, saver, other)
    }

    /** Stores for each month an amount out of [from] that fits [to] and [orTo], and a rejected match with [to]. */
    private fun storeToPairByHand(from: Account, to: Account, orTo: Account) {
        val months = List(YEARS * 12) { LocalDate.of(LAST_YEAR - YEARS + 1, 1, 15).plusMonths(it.toLong()) }
        val ambiguous = months.mapIndexed { month, date -> importedTransaction(date, 20_000L + month) }
        val toReject = months.mapIndexed { month, date -> importedTransaction(date, 30_000L + month) }
        val outs = (ambiguous + toReject).map { importedTransaction(it.date, -it.amount.value) }
        imports.storeImport(from, *outs.toTypedArray())
        imports.storeImport(to, *(ambiguous + toReject).toTypedArray())
        imports.storeImport(orTo, *ambiguous.toTypedArray())
        val couldPair = transfers.unpairedWithOpposite().filter { it.account in listOf(from, to, orTo) }
        val rejected = Transfer.unambiguousAmong(couldPair, rejected = emptySet())
        rejected.forEach { transfers.reject(it.match) }
        val groups = AmbiguousTransfers.among(couldPair, transfers.rejected())
        check(groups.size == months.size && rejected.size == months.size) {
            "${groups.size} amounts are left to pair, and ${rejected.size} matches rejected"
        }
    }

    /** Stores a year of [account]'s transactions; where [transferSide] gives a row's cents, it is a Transfer's side. */
    private fun storeYear(account: Account, year: Int, transferSide: (row: Int) -> Long?) {
        val rows = datesOver(year).mapIndexed { row, date ->
            val cents = transferSide(row) ?: if (row % 10 == 0) 250_000L else -(row % 9_000 + 100L)
            importedTransaction(date, cents)
        }
        imports.storeImport(account, *rows.toTypedArray())
    }

    @Test
    fun `the last 12 months answer at p95 under 200 ms and p99 under 500 ms`() {
        // Given ten years of data, and a warmed-up backend
        // When the summary is asked for over and over
        val timings = timed("/api/money-in-out?today=2026-12-20")

        // Then it meets ADR 0001's dashboard targets
        assertMeetsTargets(timings)
    }

    @Test
    fun `a month's transactions answer at p95 under 200 ms and p99 under 500 ms`() {
        // Given ten years of data, and a warmed-up backend
        // When a month's transactions are asked for over and over
        val timings = timed("/api/money-in-out/transactions?month=2026-12")

        // Then it meets ADR 0001's dashboard targets
        assertMeetsTargets(timings)
    }

    @Test
    fun `what is left for the user to pair answers at p95 under 200 ms and p99 under 500 ms`() {
        // Given ten years of data, and a warmed-up backend
        // When the ambiguous Transfers are asked for over and over
        val timings = timed("/api/transfers/ambiguous")

        // Then it meets ADR 0001's dashboard targets
        assertMeetsTargets(timings)
    }

    private fun assertMeetsTargets(timings: List<Double>) {
        val summary = summary(timings)
        assertThat(percentile(timings, P95)).describedAs("p95 of %s", summary).isLessThan(P95_TARGET_MS)
        assertThat(percentile(timings, P99)).describedAs("p99 of %s", summary).isLessThan(P99_TARGET_MS)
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
