package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.MonthSums
import io.github.skrymer.njord.accounts.domain.TransferSide
import org.springframework.stereotype.Service
import java.time.LocalDate
import java.time.YearMonth

/** Where the Imported transactions of every Account are read from. */
interface ImportedTransactionRepository {
    /**
     * Every Account's Imported transactions dated [from] to [through], both included: newest first, then by Account
     * name in any case, then in the Institution's own order (a later Import first, each in its file's order).
     */
    fun dated(from: LocalDate, through: LocalDate): List<AccountTransaction>

    /**
     * The rejected matches of the transactions dated [from] to [through], both included: by a transaction's id, the
     * other side of each, newest first. Only those the user can still take back, with neither side paired.
     */
    fun rejectedMatches(from: LocalDate, through: LocalDate): Map<Long, List<TransferSide>>

    /**
     * What each month [from] to [through], both included, comes to across every Account, in no order. A paired
     * Transfer's sides are in no sum, and a month with nothing else has none.
     */
    fun sumsPerMonth(from: YearMonth, through: YearMonth): List<MonthSums>
}

/** Reads the Imported transactions across all Accounts, for the contexts that count them. */
@Service
class ImportedTransactions(private val repository: ImportedTransactionRepository) {
    /** Every Account's Imported transactions dated [from] to [through], both included. */
    fun dated(from: LocalDate, through: LocalDate): List<AccountTransaction> = repository.dated(from, through)

    /** The other side of each rejected match of the transactions dated [from] to [through], by their id. */
    fun rejectedMatches(from: LocalDate, through: LocalDate): Map<Long, List<TransferSide>> =
        repository.rejectedMatches(from, through)

    /** What each month [from] to [through] comes to, paired Transfers left out; a month with nothing else has none. */
    fun sumsPerMonth(from: YearMonth, through: YearMonth): List<MonthSums> = repository.sumsPerMonth(from, through)
}
