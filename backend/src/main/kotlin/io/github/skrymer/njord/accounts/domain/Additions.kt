package io.github.skrymer.njord.accounts.domain

import java.time.LocalDate

/**
 * An Imported transaction's identity across Imports: its Account, date, description and amount, and its
 * [occurrence] among the identical rows of its file, from 1. Never the running balance, which changes with the
 * order the Institution lists a day's rows in.
 */
data class Fingerprint(
    val accountId: Long,
    val date: LocalDate,
    val description: String,
    val amount: Cents,
    val occurrence: Int,
)

/** An Imported transaction, a file's row or one an Account holds, with its Fingerprint in that Account. */
data class FingerprintedTransaction(val fingerprint: Fingerprint, val transaction: ImportedTransaction)

/**
 * What an Import of [reading] adds to its Account: the [transactions] the Account didn't hold yet, and the
 * [mismatch] in the Account's balances once they are in, as the user reads it, if there is one.
 */
data class Additions(
    val reading: Reading,
    val transactions: List<FingerprintedTransaction>,
    val mismatch: String?,
) {
    /** How many of the file's rows the Account already held. */
    val skipped: Int get() = reading.transactions.size - transactions.size

    val status: ImportStatus
        get() = when {
            reading.refusal != null -> ImportStatus.REFUSED
            mismatch != null -> ImportStatus.FLAGGED
            else -> ImportStatus.IMPORTED
        }

    /** Why the Import was refused or flagged, as the user sees it, or null when it was neither. */
    val reason: String? get() = reading.refusal?.reason ?: mismatch

    companion object {
        /** The additions to the Account [accountId], which holds the Imported transactions [held], oldest first. */
        fun of(accountId: Long, reading: Reading, held: List<FingerprintedTransaction>): Additions {
            val heldFingerprints = held.map { it.fingerprint }.toSet()
            val added = fingerprinted(accountId, reading.transactions).filterNot { it.fingerprint in heldFingerprints }
            val account = Reconciliation((held + added.asReversed()).map { it.transaction })
            return Additions(reading, added, account.mismatch(reading.transactions))
        }

        /**
         * Each of a Reading's [rows] with its Fingerprint. They are newest first, so identical rows are counted
         * from the end: the oldest keeps its occurrence when a newer file lists a later one above it.
         */
        private fun fingerprinted(accountId: Long, rows: List<ImportedTransaction>): List<FingerprintedTransaction> {
            val seen = mutableMapOf<Fingerprint, Int>()
            return rows.asReversed().map { row ->
                val first = Fingerprint(accountId, row.date, row.description, row.amount, occurrence = 1)
                val occurrence = seen.getOrDefault(first, 0) + 1
                seen[first] = occurrence
                FingerprintedTransaction(first.copy(occurrence = occurrence), row)
            }.asReversed()
        }
    }
}
