package io.github.skrymer.njord.accounts.domain

/** A stored Imported transaction, on the Account it was imported into. */
data class AccountTransaction(val id: Long, val account: Account, val transaction: ImportedTransaction)
