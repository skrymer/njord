package io.github.skrymer.njord.accounts.domain

import java.time.Instant

/**
 * How an Import ended: its file read, each row added or skipped, and flagged when the Account's balances then
 * don't reconcile; or refused whole by its Importer.
 */
enum class ImportStatus { IMPORTED, FLAGGED, REFUSED }

/**
 * One run that brought a file into an Account, committed whole: how many Imported transactions it [added], and
 * how many of its rows it [skipped], as the Account already held them.
 * A Refused import has the Importer's [reason] and adds nothing, a Flagged one's names the balances that don't
 * match, and an imported one has none.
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
        require((status == ImportStatus.IMPORTED) == (reason == null)) {
            "A Refused or Flagged import has its reason, and an imported one has none"
        }
    }
}
