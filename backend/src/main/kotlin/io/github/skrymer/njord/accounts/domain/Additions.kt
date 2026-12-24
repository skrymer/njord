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

/** A file's row, with the Fingerprint it has in an Account. */
data class FingerprintedTransaction(val fingerprint: Fingerprint, val transaction: ImportedTransaction)

/** What an Import of [reading] adds to its Account: the [transactions] the Account didn't hold yet. */
data class Additions(val reading: Reading, val transactions: List<FingerprintedTransaction>) {
    /** How many of the file's rows the Account already held. */
    val skipped: Int get() = reading.transactions.size - transactions.size

    companion object {
        /** The additions to the Account [accountId], which holds the Fingerprints [held]. */
        fun of(accountId: Long, reading: Reading, held: Set<Fingerprint>): Additions =
            Additions(reading, fingerprinted(accountId, reading.transactions).filterNot { it.fingerprint in held })

        /**
         * Each of a file's [rows] with its Fingerprint. A file lists its newest row first, so identical rows are
         * counted from its end: the oldest keeps its occurrence when a newer file lists a later one above it.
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
