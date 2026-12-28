package io.github.skrymer.njord.budgeting.domain

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Cents
import java.time.YearMonth

/** A month's Money in (zero or more) and Money out (zero or less). */
data class MonthInOut(val month: YearMonth, val moneyIn: Cents, val moneyOut: Cents) {
    init {
        require(moneyIn.value >= 0) { "Money in is zero or more, not ${moneyIn.value}" }
        require(moneyOut.value <= 0) { "Money out is zero or less, not ${moneyOut.value}" }
    }

    val net: Cents get() = Cents(moneyIn.value + moneyOut.value)
}

/** Several months' Money in and Money out together. */
data class TotalInOut(val moneyIn: Cents, val moneyOut: Cents) {
    val net: Cents get() = Cents(moneyIn.value + moneyOut.value)
}

/** Consecutive [months], oldest first, and what they come to. */
data class MoneyInOutSummary(val months: List<MonthInOut>) {
    init {
        require(months.zipWithNext().all { (earlier, later) -> later.month == earlier.month.plusMonths(1) }) {
            "The months follow each other, oldest first, not ${months.map { it.month }}"
        }
    }

    val totals: TotalInOut
        get() = TotalInOut(Cents(months.sumOf { it.moneyIn.value }), Cents(months.sumOf { it.moneyOut.value }))
}

/** Money in and Money out per month across all Accounts; a refund is money in, and a paired Transfer is neither. */
object MoneyInOut {
    fun per(months: List<YearMonth>, transactions: List<AccountTransaction>): List<MonthInOut> {
        val counted = transactions.filter { it.transferWith == null }.map { it.transaction }
        val byMonth = counted.groupBy { YearMonth.from(it.date) }
        return months.map { month ->
            val amounts = byMonth[month].orEmpty().map { it.amount.value }
            MonthInOut(month, Cents(amounts.filter { it > 0 }.sum()), Cents(amounts.filter { it < 0 }.sum()))
        }
    }
}
