package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.Additions
import io.github.skrymer.njord.accounts.domain.Fingerprint
import io.github.skrymer.njord.accounts.domain.FingerprintedTransaction
import io.github.skrymer.njord.accounts.domain.Import
import io.github.skrymer.njord.accounts.domain.ImportFile
import io.github.skrymer.njord.accounts.domain.ImportStatus
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.jooq.tables.references.ACCOUNT
import io.github.skrymer.njord.jooq.tables.references.IMPORT
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import org.jooq.DSLContext
import org.jooq.Record
import org.springframework.stereotype.Repository
import java.time.Instant
import java.time.ZoneOffset

@Repository
class JooqImportRepository(private val dsl: DSLContext) : ImportRepository {
    override fun held(accountId: Long): List<FingerprintedTransaction> =
        dsl.selectFrom(IMPORTED_TRANSACTION)
            .where(IMPORTED_TRANSACTION.ACCOUNT_ID.eq(accountId))
            // an Import's rows are stored in its file's order, so a higher id is a row further down the file
            .orderBy(IMPORTED_TRANSACTION.DATE, IMPORTED_TRANSACTION.IMPORT_ID, IMPORTED_TRANSACTION.ID.desc())
            .fetch { stored ->
                val occurrence = checkNotNull(stored.occurrence) { "A stored transaction has an occurrence" }
                val transaction = stored.toImportedTransaction()
                FingerprintedTransaction(
                    Fingerprint(
                        accountId, transaction.date, transaction.description, transaction.amount, occurrence,
                    ),
                    transaction,
                )
            }

    override fun record(account: Account, file: ImportFile, at: Instant, additions: Additions): Import {
        val transactions = additions.transactions
        val id = dsl.insertInto(IMPORT)
            .set(IMPORT.ACCOUNT_ID, account.id)
            .set(IMPORT.FILE_NAME, file.name)
            .set(IMPORT.FILE, file.bytes)
            .set(IMPORT.IMPORTED_AT, at.atOffset(ZoneOffset.UTC))
            .set(IMPORT.ADDED, transactions.size)
            .set(IMPORT.SKIPPED, additions.skipped)
            .set(IMPORT.STATUS, additions.status.name)
            .set(IMPORT.REASON, additions.reason)
            .returningResult(IMPORT.ID)
            .fetchSingle { checkNotNull(it.value1()) { "A stored import has an id" } }
        dsl.batchInsert(
            transactions.map { (fingerprint, transaction) ->
                dsl.newRecord(IMPORTED_TRANSACTION).apply {
                    accountId = fingerprint.accountId
                    importId = id
                    date = fingerprint.date
                    description = fingerprint.description
                    amount = fingerprint.amount.value
                    balance = transaction.balance.value
                    occurrence = fingerprint.occurrence
                }
            },
        ).execute()
        return Import(
            id, at, file.name, account, transactions.size, additions.skipped, additions.status, additions.reason,
        )
    }

    override fun newestFirst(): List<Import> =
        summaries().orderBy(IMPORT.IMPORTED_AT.desc(), IMPORT.ID.desc()).fetch { it.toImport() }

    override fun findLocked(id: Long): Import? =
        summaries().where(IMPORT.ID.eq(id)).forNoKeyUpdate().fetchOne { it.toImport() }

    override fun undo(import: Import): Int {
        dsl.update(IMPORT).set(IMPORT.STATUS, import.status.name).where(IMPORT.ID.eq(import.id)).execute()
        return dsl.deleteFrom(IMPORTED_TRANSACTION).where(IMPORTED_TRANSACTION.IMPORT_ID.eq(import.id)).execute()
    }

    /** Each Import with its Account, without the stored file, which no summary shows. */
    private fun summaries() =
        dsl.select(IMPORT.asterisk().except(IMPORT.FILE), ACCOUNT.asterisk())
            .from(IMPORT)
            .join(ACCOUNT).on(ACCOUNT.ID.eq(IMPORT.ACCOUNT_ID))
}

/** A row of an Import and its Account; the ids are nullable in the records only because the database generates them. */
private fun Record.toImport(): Import {
    val import = into(IMPORT)
    return Import(
        checkNotNull(import.id) { "A stored import has an id" },
        import.importedAt.toInstant(),
        import.fileName,
        into(ACCOUNT).toAccount(),
        import.added,
        checkNotNull(import.skipped) { "A stored import has a skipped count" },
        ImportStatus.valueOf(import.status),
        import.reason,
    )
}
