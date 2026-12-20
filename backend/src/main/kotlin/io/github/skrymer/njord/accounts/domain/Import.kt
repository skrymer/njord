package io.github.skrymer.njord.accounts.domain

import java.time.Instant

/** How an Import ended: its rows added, or its file refused whole by its Importer. */
enum class ImportStatus { IMPORTED, REFUSED }

/**
 * One run that brought a file into an Account, committed whole, and the Imported transactions it added.
 * A Refused import has the Importer's [reason] and adds nothing; an imported one has no reason.
 */
data class Import(
    val id: Long,
    val importedAt: Instant,
    val fileName: String,
    val account: Account,
    val added: Int,
    val status: ImportStatus,
    val reason: String?,
) {
    init {
        require((status == ImportStatus.REFUSED) == (reason != null)) {
            "A Refused import has its Importer's reason, and an imported one has none"
        }
    }
}
