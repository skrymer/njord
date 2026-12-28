package io.github.skrymer.njord.accounts.domain

/**
 * A stored Imported transaction, on the Account it was imported into; [transferWith] is the other side's Account
 * while it is paired into a Transfer.
 */
data class AccountTransaction(
    val id: Long,
    val account: Account,
    val transaction: ImportedTransaction,
    val transferWith: Account?,
) {
    val isPaired: Boolean get() = transferWith != null
}
