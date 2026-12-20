package io.github.skrymer.njord.budgeting.service

import io.github.skrymer.njord.accounts.service.ImportedTransactions
import io.github.skrymer.njord.budgeting.domain.Category
import io.github.skrymer.njord.budgeting.domain.MoneyInOut
import io.github.skrymer.njord.budgeting.domain.MonthInOut
import io.github.skrymer.njord.budgeting.domain.MonthTransaction
import io.github.skrymer.njord.budgeting.domain.Months
import org.springframework.stereotype.Service
import java.time.LocalDate
import java.time.YearMonth

/** Money in and Money out for the months the Money in & out screen shows, and what made them up. */
@Service
class MoneyInOutService(private val transactions: ImportedTransactions) {
    /** The [count] months ending with the client's [today], oldest first. */
    fun endingWith(today: LocalDate, count: Int = MONTHS_SHOWN): List<MonthInOut> {
        val months = Months.endingWith(today, count)
        val dated = transactions.dated(months.first().atDay(1), months.last().atEndOfMonth())
        return MoneyInOut.per(months, dated.map { it.transaction })
    }

    /** Every Account's transactions in [month]; none has a Category but Uncategorised yet. */
    fun transactionsIn(month: YearMonth): List<MonthTransaction> =
        transactions.dated(month.atDay(1), month.atEndOfMonth()).map { MonthTransaction(it, Category.UNCATEGORISED) }

    private companion object {
        const val MONTHS_SHOWN = 12
    }
}
