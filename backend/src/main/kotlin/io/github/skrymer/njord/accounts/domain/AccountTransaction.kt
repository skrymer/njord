package io.github.skrymer.njord.accounts.domain

/**
 * A stored Imported transaction, on the Account it was imported into. While it is paired into a Transfer,
 * [transferWith] is the Account on the Transfer's other side; it is null while it isn't.
 */
data class AccountTransaction(
    val id: Long,
    val account: Account,
    val transaction: ImportedTransaction,
    val transferWith: Account? = null,
)
