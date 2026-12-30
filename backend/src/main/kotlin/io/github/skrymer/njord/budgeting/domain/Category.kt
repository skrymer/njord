package io.github.skrymer.njord.budgeting.domain

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.TransferSide

/** What an Imported transaction was for; each has exactly one. */
@JvmInline
value class Category(val name: String) {
    companion object {
        /** The Category of a transaction no Categorisation rule or user has given another. */
        val UNCATEGORISED = Category("Uncategorised")
    }
}

/**
 * One of a month's transactions, with its Category and the other side of each of its rejected matches the user can
 * still take back.
 */
data class MonthTransaction(
    val transaction: AccountTransaction,
    val category: Category,
    val rejectedMatches: List<TransferSide>,
)
