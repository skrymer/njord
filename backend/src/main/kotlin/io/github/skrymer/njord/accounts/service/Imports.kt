package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.Additions
import io.github.skrymer.njord.accounts.domain.FingerprintedTransaction
import io.github.skrymer.njord.accounts.domain.Import
import io.github.skrymer.njord.accounts.domain.ImportFile
import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.domain.NoSuchAccount
import io.github.skrymer.njord.accounts.domain.NoSuchImport
import io.github.skrymer.njord.accounts.domain.Transfer
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.Instant

/** Where Imports and the Imported transactions they add are kept. */
interface ImportRepository {
    /**
     * The Imported transactions the Account holds, each with its Fingerprint: oldest day first, and within a day an
     * earlier Import's before a later one's, each Import's from its file's last row to its first.
     */
    fun held(accountId: Long): List<FingerprintedTransaction>

    /** Stores [file] as an Import into [account] with its [additions], ending as they say, and returns it. */
    fun record(account: Account, file: ImportFile, at: Instant, additions: Additions): Import

    fun newestFirst(): List<Import>

    /** The Import with this id, or null. */
    fun find(id: Long): Import?

    /**
     * Stores that [import] is undone, and removes the Imported transactions it added; those it skipped are an
     * earlier Import's, and stay. Returns how many it removed.
     */
    fun undo(import: Import): Int
}

/** Imports a file into an Account through its Institution's Importer, whole or not at all. */
@Service
class Imports(
    private val accounts: AccountRepository,
    private val imports: ImportRepository,
    private val transfers: TransferRepository,
    importers: List<Importer>,
    private val clock: Clock,
) {
    private val importers = importers.associateBy { it.institution }

    init {
        val lacking = Institution.entries - this.importers.keys
        require(lacking.isEmpty()) { "No Importer for ${lacking.joinToString()}" }
    }

    /** Logs the Institution, row counts and duration of each Import; never a description or an amount (ADR 0001). */
    @Transactional
    fun import(accountId: Long, file: ImportFile): Import {
        val started = clock.millis()
        val account = accounts.allLocked().find { it.id == accountId } ?: throw NoSuchAccount(accountId)
        val importer = importers.getValue(account.institution)
        val reading = importer.read(file.bytes)
        val additions = Additions.of(account.id, reading, held = imports.held(account.id))
        val import = imports.record(account, file, clock.instant(), additions)
        if (reading.refusal == null) pairTransfers()
        val refusedAt = reading.refusal?.let { " refusedAt=row ${it.row}, ${it.field}" }.orEmpty()
        log.info(
            "Import into account {}: institution={} rows={} added={} status={}{} durationMs={}",
            account.id, account.institution, reading.transactions.size, import.added, import.status, refusedAt,
            clock.millis() - started,
        )
        return import
    }

    /** Undoes the whole Import: its Account no longer holds the Imported transactions it added. */
    @Transactional
    fun undo(id: Long): Import {
        accounts.allLocked() // before the Import is read, so an undo of it that ran meanwhile is seen
        val undone = (imports.find(id) ?: throw NoSuchImport(id)).undone()
        val removed = imports.undo(undone)
        pairTransfers()
        log.info("Undo of import {}: account={} removed={}", undone.id, undone.account.id, removed)
        return undone
    }

    /** Every Import, newest first. */
    fun list(): List<Import> = imports.newestFirst()

    /** Pairs the unambiguous Transfers among every Account's unpaired transactions; those already paired stay so. */
    private fun pairTransfers() = transfers.pair(Transfer.unambiguousAmong(transfers.unpaired()))

    private companion object {
        val log: Logger = LoggerFactory.getLogger(Imports::class.java)
    }
}
