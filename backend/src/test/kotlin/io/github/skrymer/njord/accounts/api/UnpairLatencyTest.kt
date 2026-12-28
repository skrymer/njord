package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.ROWS_A_YEAR
import io.github.skrymer.njord.accounts.datesOver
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
 * Unpairing a Transfer against ADR 0001's target for an edit: p95 under 100 ms over ten years of made-up data, 5,000
 * Imported transactions a year of which 500 are Transfers to another Account.
 * It runs in `performanceTest`, on a database of its own, never in the fast suite.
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
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        for (year in 2017..2026) {
            val rows = datesOver(year).mapIndexed { row, date -> date to transferCents(row) }
            val out = rows.map { (date, cents) -> importedTransaction(date, -(cents ?: 450), balance = 62_045) }
            val into = rows.mapNotNull { (date, cents) -> cents?.let { importedTransaction(date, it) } }
            imports.storeImport(everyday, *out.toTypedArray())
            imports.storeImport(saver, *into.toTypedArray())
        }
        val held = transfers.unpaired().filter { it.account == everyday || it.account == saver }
        val paired = Transfer.unambiguousAmong(held, rejected = emptySet())
        transfers.pair(paired)
        assertThat(paired).hasSize(ROWS_A_YEAR)

        // When the user unpairs one after another, once the backend is warmed up
        val timings = paired.take(WARM_UP + SAMPLES).map { it.match }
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

    private companion object {
        const val WARM_UP = 20
        const val SAMPLES = 100
    }
}
