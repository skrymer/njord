package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.ROWS_A_YEAR
import io.github.skrymer.njord.accounts.datesOver
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.domain.Transfer
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.service.TransferRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.accounts.transferCents
import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.measureTime

/**
 * Unpairing, pairing and rejecting a Transfer against ADR 0001's target for an edit: p95 under 100 ms over ten years
 * of made-up data, 5,000 Imported transactions a year of which 500 are Transfers to another Account.
 * It runs in `performanceTest`, on a database of its own, and in `test` only with `-PwithPerformance`.
 */
@Tag("performance")
@SpringBootTest
@AutoConfigureMockMvc
class UnpairLatencyTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    @Autowired
    lateinit var transfers: TransferRepository

    @Test
    fun `unpairing answers at p95 under 100 ms over ten years of data`() {
        // Given ten years of transactions, their Transfers paired
        val paired = tenYearsPaired()
        assertThat(paired).hasSize(ROWS_A_YEAR)

        // When the user unpairs one after another, once the backend is warmed up
        val timings = paired.take(WARM_UP + SAMPLES)
            .map { (out, into) ->
                measureTime {
                    val result = mvc.delete().uri("/api/transfers/$out/$into").with(localCaller()).exchange()
                    assertThat(result).hasStatus(204)
                }
            }.drop(WARM_UP).sorted()

        // Then 95 in 100 take under 100 ms
        println("unpair, ${timings.size} calls: median ${timings[SAMPLES / 2]}, p95 ${timings[SAMPLES * 95 / 100 - 1]}")
        assertThat(timings).hasSize(SAMPLES)
        assertThat(timings[SAMPLES * 95 / 100 - 1]).isLessThan(100.milliseconds)
    }

    @Test
    fun `pairing and rejecting each answer at p95 under 100 ms over ten years of data`() {
        // Given ten years of transactions, some of their Transfers unpaired, of amounts no other test has
        val (some, others) = tenYearsPaired(over = 10_000).chunked(WARM_UP + SAMPLES)
        (some + others).forEach { transfers.unpair(it) }

        // When the user pairs some one after another, and says others are "Not a transfer"
        val timings = mapOf(
            "pair" to some.timed { (out, into) -> mvc.post().uri("/api/transfers/$out/$into") },
            "reject" to others.timed { (out, into) -> mvc.post().uri("/api/rejected-matches/$out/$into") },
        )

        // Then 95 in 100 of each take under 100 ms
        for ((edit, times) in timings) {
            val p95 = times[SAMPLES * 95 / 100 - 1]
            println("$edit, ${times.size} calls: median ${times[SAMPLES / 2]}, p95 $p95")
            assertThat(times).describedAs(edit).hasSize(SAMPLES)
            assertThat(p95).describedAs(edit).isLessThan(100.milliseconds)
        }
    }

    /** Stores ten years of two new Accounts' transactions, their Transfers paired and each [over] cents larger. */
    private fun tenYearsPaired(over: Long = 0): List<Match> {
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        for (year in 2017..2026) {
            val rows = datesOver(year).mapIndexed { row, date -> date to transferCents(row)?.plus(over) }
            val out = rows.map { (date, cents) -> importedTransaction(date, -(cents ?: 450), balance = 62_045) }
            val into = rows.mapNotNull { (date, cents) -> cents?.let { importedTransaction(date, it) } }
            imports.storeImport(everyday, *out.toTypedArray())
            imports.storeImport(saver, *into.toTypedArray())
        }
        val held = transfers.unpaired().filter { it.account == everyday || it.account == saver }
        val paired = Transfer.unambiguousAmong(held, rejected = emptySet())
        transfers.pair(paired)
        return paired.map { it.match }
    }

    /** How long the [edit] of each of these took, shortest first, but for the first ones, which warm the backend up. */
    private fun List<Match>.timed(edit: (Match) -> MockMvcTester.MockMvcRequestBuilder) =
        map { match ->
            measureTime { assertThat(edit(match).with(localCaller()).exchange()).hasStatus2xxSuccessful() }
        }.drop(WARM_UP).sorted()

    private companion object {
        const val WARM_UP = 20
        const val SAMPLES = 100
    }
}
