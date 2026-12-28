package io.github.skrymer.njord.budgeting.domain

import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.MonthSums
import org.junit.jupiter.api.Test
import java.time.LocalDate
import java.time.YearMonth
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

/** Money in and Money out per month: the sums of a month's positive, and of its negative, Imported transactions. */
class MoneyInOutTest {
    @Test
    fun `the months are the 12 ending with today's, oldest first`() {
        // Given a day in December 2026
        val today = LocalDate.of(2026, 12, 20)

        // When the months ending with it are taken
        val months = Months.endingWith(today, count = 12)

        // Then they run from January to December 2026
        assertEquals((1..12).map { YearMonth.of(2026, it) }, months)
    }

    @Test
    fun `a month's Money in is its positive sum and its Money out its negative one, and a month without any is zero`() {
        // Given what November's and December's transactions come to, and an October without any
        val (october, november, december) = (10..12).map { YearMonth.of(2026, it) }
        val sums = listOf(
            MonthSums(december, positive = Cents(502_000), negative = Cents(-57_345)),
            MonthSums(november, positive = Cents(0), negative = Cents(-8_000)),
        )

        // When October to December are taken
        val summary = MoneyInOut.per(listOf(october, november, december), sums)

        // Then each month has its own, oldest first, and October is zero, not missing
        assertEquals(
            listOf(
                MonthInOut(october, Cents(0), Cents(0)),
                MonthInOut(november, Cents(0), Cents(-8_000)),
                MonthInOut(december, Cents(502_000), Cents(-57_345)),
            ),
            summary,
        )
    }

    @Test
    fun `a month's Net is its Money in less what went out`() {
        // Given a month with 500.00 in and 123.45 out
        val month = MonthInOut(YearMonth.of(2026, 12), moneyIn = Cents(50_000), moneyOut = Cents(-12_345))

        // When its Net is read
        // Then it is 376.55
        assertEquals(Cents(37_655), month.net)
    }

    @Test
    fun `several months' totals are the sums of their Money in and Money out, and the Net of those`() {
        // Given a November that spent more than it earned, and a December that didn't
        val november = MonthInOut(YearMonth.of(2026, 11), moneyIn = Cents(448_000), moneyOut = Cents(-589_000))
        val december = MonthInOut(YearMonth.of(2026, 12), moneyIn = Cents(614_000), moneyOut = Cents(-461_050))

        // When the two are totalled
        val totals = MoneyInOutSummary(listOf(november, december)).totals

        // Then 10,620.00 came in and 10,500.50 went out, which leaves 119.50
        assertEquals(
            listOf(Cents(1_062_000), Cents(-1_050_050), Cents(11_950)),
            listOf(totals.moneyIn, totals.moneyOut, totals.net),
        )
    }

    @Test
    fun `a summary's months follow each other, oldest first`() {
        // Given a December, and the November before it
        val november = MonthInOut(YearMonth.of(2026, 11), moneyIn = Cents(448_000), moneyOut = Cents(-589_000))
        val december = MonthInOut(YearMonth.of(2026, 12), moneyIn = Cents(614_000), moneyOut = Cents(-461_050))

        // When a summary is made of them newest first
        // Then it is refused
        assertFailsWith<IllegalArgumentException> { MoneyInOutSummary(listOf(december, november)) }
    }

    @Test
    fun `a month's Money in is never below zero`() {
        // Given a December whose Money in would be one cent below zero
        val december = YearMonth.of(2026, 12)

        // When it is made
        // Then it is refused
        assertFailsWith<IllegalArgumentException> { MonthInOut(december, moneyIn = Cents(-1), moneyOut = Cents(0)) }
    }

    @Test
    fun `a month's Money out is never above zero`() {
        // Given a December whose Money out would be one cent above zero
        val december = YearMonth.of(2026, 12)

        // When it is made
        // Then it is refused
        assertFailsWith<IllegalArgumentException> { MonthInOut(december, moneyIn = Cents(0), moneyOut = Cents(1)) }
    }
}
