package io.github.skrymer.njord.budgeting.service

import io.github.skrymer.njord.accounts.service.ImportedTransactions
import io.github.skrymer.njord.budgeting.domain.Category
import io.github.skrymer.njord.budgeting.domain.MoneyInOut
import io.github.skrymer.njord.budgeting.domain.MoneyInOutSummary
import io.github.skrymer.njord.budgeting.domain.MonthTransaction
import io.github.skrymer.njord.budgeting.domain.Months
import org.springframework.stereotype.Service
import java.time.LocalDate
import java.time.YearMonth

/** Money in and Money out for the months the Money in & out screen shows, and what made them up. */
@Service
class MoneyInOutService(private val transactions: ImportedTransactions) {
    /** The 12 months ending with the client's [today], oldest first. */
    fun endingWith(today: LocalDate): MoneyInOutSummary {
        val months = Months.endingWith(today, Months.SHOWN)
        return MoneyInOutSummary(MoneyInOut.per(months, transactions.sumsPerMonth(months.first(), months.last())))
    }

    /** Every Account's transactions in [month]; none has a Category but Uncategorised yet. */
    fun transactionsIn(month: YearMonth): List<MonthTransaction> {
        val rejected = transactions.rejectedMatches(month.atDay(1), month.atEndOfMonth())
        return transactions.dated(month.atDay(1), month.atEndOfMonth())
            .map { MonthTransaction(it, Category.UNCATEGORISED, rejected[it.id].orEmpty()) }
    }
}
