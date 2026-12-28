package io.github.skrymer.njord.accounts.domain

/**
 * A stored Imported transaction, on the Account it was imported into; [transferWith] is the other side while it is
 * paired into a Transfer.
 */
data class AccountTransaction(
    val id: Long,
    val account: Account,
    val transaction: ImportedTransaction,
    val transferWith: TransferSide?,
) {
    val isPaired: Boolean get() = transferWith != null
}

/** The other side of a paired Transfer: a stored Imported transaction on another Account. */
data class TransferSide(val id: Long, val account: Account, val transaction: ImportedTransaction)
