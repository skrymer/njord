package io.github.skrymer.njord.accounts.domain

/**
 * Why an Importer refused a file: the first row it couldn't read, the field it couldn't read there, and
 * the reason the user sees, which quotes the value. The log takes the row and the field alone (ADR 0001).
 */
data class Refusal(val row: Int, val field: String, val reason: String)

/** What an Importer made of a file: every row read, or the whole file refused. */
sealed interface Reading {
    /**
     * Every row read, those the Account already holds included: none from a refused file. They keep the file's order,
     * which an Importer turns newest first where its format lists rows otherwise. The user may have re-sorted the
     * file, so a row's date and balance tell its place, not its position.
     */
    val transactions: List<ImportedTransaction>

    /** Why the file was refused, or null when it was read. */
    val refusal: Refusal?

    data class Read(override val transactions: List<ImportedTransaction>) : Reading {
        override val refusal get() = null
    }

    data class Refused(override val refusal: Refusal) : Reading {
        override val transactions get() = emptyList<ImportedTransaction>()
    }
}
