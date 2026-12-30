package io.github.skrymer.njord.accounts.api

import com.jayway.jsonpath.JsonPath
import io.github.skrymer.njord.accounts.ROWS_A_YEAR
import io.github.skrymer.njord.accounts.datesOver
import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.pairBetween
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.service.TransferRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.accounts.transferCents
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester
import kotlin.time.Duration.Companion.seconds
import kotlin.time.measureTimedValue

/**
 * An Import against ADR 0001's target: a year's file, 5,000 rows, in under 5 s, into an Account that already holds
 * ten years of them. It runs in `performanceTest`, on a database of its own, and in `test` only with
 * `-PwithPerformance`.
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

    @Autowired
    lateinit var transfers: TransferRepository

    @Test
    fun `a file of 5,000 rows imports in under 5 s, new or already imported, into an Account with ten years of them`() {
        // Given an Account that holds ten years of transactions, its Transfers to another paired, and the next year's
        // file, whose Transfers' other sides are held too
        val account = accounts.storeAccount()
        val saver = accounts.storeAccount()
        for (year in 2016..2025) imports.storeImport(account, *yearOut(year).toTypedArray())
        for (year in 2016..2026) imports.storeImport(saver, *transfersIn(year).toTypedArray())
        transfers.pairBetween(account, saver)
        assertThat(unpairedOn(saver)).isEqualTo(TRANSFERS_A_YEAR)
        val file = commBankFile(yearOut(2026))

        // When the file is imported, and then imported again
        val (added, adding) = measureTimedValue { mvc.importFile(account.id, file).response.contentAsString }
        val (skipped, skipping) = measureTimedValue { mvc.importFile(account.id, file).response.contentAsString }
        println("$ROWS_A_YEAR rows: added in $adding, skipped in $skipping")

        // Then each takes under 5 s, the first adding every row and pairing its Transfers, the second skipping them all
        assertThat(JsonPath.read<Int>(added, "$.added")).isEqualTo(ROWS_A_YEAR)
        assertThat(unpairedOn(saver)).isZero()
        assertThat(JsonPath.read<Int>(skipped, "$.skipped")).isEqualTo(ROWS_A_YEAR)
        assertThat(adding).isLessThan(TARGET)
        assertThat(skipping).isLessThan(TARGET)
    }

    /** A year of money out: coffees, and every tenth row a Transfer's side. */
    private fun yearOut(year: Int) = datesOver(year).mapIndexed { row, date ->
        importedTransaction(date, cents = -(transferCents(row) ?: 450), balance = 62_045)
    }

    /** The other side of each of the Transfers in [yearOut], the same day. */
    private fun transfersIn(year: Int) = datesOver(year).mapIndexedNotNull { row, date ->
        transferCents(row)?.let { importedTransaction(date, it) }
    }

    private fun unpairedOn(account: Account) = transfers.unpaired().count { it.account == account }

    private companion object {
        val TARGET = 5.seconds
        const val TRANSFERS_A_YEAR = ROWS_A_YEAR / 10
    }
}
