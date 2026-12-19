package io.github.skrymer.njord.accounts.domain

import java.time.Instant

/** How an Import ended. */
enum class ImportStatus { IMPORTED }

/** One run that brought a file into an Account, committed whole, and the Imported transactions it added. */
data class Import(
    val id: Long,
    val importedAt: Instant,
    val fileName: String,
    val account: Account,
    val added: Int,
    val status: ImportStatus,
)
