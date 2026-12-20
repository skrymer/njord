package io.github.skrymer.njord.accounts.domain

/**
 * Why an Importer refused a file: the first row it couldn't read, the field it couldn't read there, and
 * the reason the user sees, which quotes the value. The log takes the row and the field alone (ADR 0001).
 */
data class Refusal(val row: Int, val field: String, val reason: String)

/** What an Importer made of a file: every row read, or the whole file refused. */
sealed interface Reading {
    /** How the Import of this file ends. */
    val status: ImportStatus

    /** The Imported transactions the Import adds: none from a refused file. */
    val transactions: List<ImportedTransaction>

    /** Why the file was refused, or null when it was read. */
    val reason: String?

    data class Read(override val transactions: List<ImportedTransaction>) : Reading {
        override val status get() = ImportStatus.IMPORTED
        override val reason get() = null
    }

    data class Refused(val refusal: Refusal) : Reading {
        override val status get() = ImportStatus.REFUSED
        override val transactions get() = emptyList<ImportedTransaction>()
        override val reason get() = refusal.reason
    }
}
