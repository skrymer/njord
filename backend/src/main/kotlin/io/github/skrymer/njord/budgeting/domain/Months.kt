package io.github.skrymer.njord.budgeting.domain

import java.time.LocalDate
import java.time.YearMonth

/** The calendar months a range of Periods covers. */
object Months {
    /** The [count] months ending with [today]'s, oldest first. */
    fun endingWith(today: LocalDate, count: Int): List<YearMonth> {
        val last = YearMonth.from(today)
        return (count - 1 downTo 0).map { last.minusMonths(it.toLong()) }
    }
}
