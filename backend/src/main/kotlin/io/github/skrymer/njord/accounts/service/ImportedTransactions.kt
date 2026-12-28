package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.DatedAmount
import org.springframework.stereotype.Service
import java.time.LocalDate

/** Where the Imported transactions of every Account are read from. */
interface ImportedTransactionRepository {
    /**
     * Every Account's Imported transactions dated [from] to [through], both included: newest first, then by Account
     * name in any case, then in the Institution's own order (a later Import first, each in its file's order).
     */
    fun dated(from: LocalDate, through: LocalDate): List<AccountTransaction>

    /** The amounts of the same transactions, in no order. */
    fun amountsDated(from: LocalDate, through: LocalDate): List<DatedAmount>
}

/** Reads the Imported transactions across all Accounts, for the contexts that count them. */
@Service
class ImportedTransactions(private val repository: ImportedTransactionRepository) {
    /** Every Account's Imported transactions dated [from] to [through], both included. */
    fun dated(from: LocalDate, through: LocalDate): List<AccountTransaction> = repository.dated(from, through)

    /** The amounts of the same transactions, for a sum that needs nothing else of them. */
    fun amountsDated(from: LocalDate, through: LocalDate): List<DatedAmount> = repository.amountsDated(from, through)
}
