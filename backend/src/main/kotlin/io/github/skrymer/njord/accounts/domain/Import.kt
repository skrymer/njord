package io.github.skrymer.njord.accounts.domain

import java.time.Instant

/**
 * How an Import ended: its file read, each row added or skipped, and flagged when the Account's balances then
 * don't reconcile; or refused whole by its Importer. Undone once the user took back what it added.
 */
enum class ImportStatus { IMPORTED, FLAGGED, REFUSED, UNDONE }

/**
 * One run that brought a file into an Account, committed whole: how many Imported transactions it [added], and
 * how many of its rows it [skipped], as the Account already held them.
 * A Refused import has the Importer's [reason] and adds nothing, a Flagged one's names the balances that don't
 * match, and an imported one has none. An undone one keeps its counts, and the reason it was flagged for if it was.
 */
data class Import(
    val id: Long,
    val importedAt: Instant,
    val fileName: String,
    val account: Account,
    val added: Int,
    val skipped: Int,
    val status: ImportStatus,
    val reason: String?,
) {
    init {
        require(status == ImportStatus.UNDONE || (status == ImportStatus.IMPORTED) == (reason == null)) {
            "A Refused or Flagged import has its reason, and an imported one has none"
        }
    }

    /** Why there is nothing to undo, or null when there is. */
    private val nothingToUndo: String?
        get() = when (status) {
            ImportStatus.IMPORTED, ImportStatus.FLAGGED -> null
            ImportStatus.REFUSED -> "Import $id was refused, so there is nothing to undo"
            ImportStatus.UNDONE -> "Import $id is already undone"
        }

    /** Whether the user can undo this Import: only one that is imported or flagged. */
    val undoable: Boolean get() = nothingToUndo == null

    /** This Import once the user has undone it. */
    fun undone(): Import {
        nothingToUndo?.let { throw NothingToUndo(it) }
        return copy(status = ImportStatus.UNDONE)
    }
}

/** Refuses the undo of an Import that has nothing to undo, saying why. */
class NothingToUndo(reason: String) : RuntimeException(reason)

/** Refuses an Import id no Import has. */
class NoSuchImport(id: Long) : RuntimeException("No Import $id")
