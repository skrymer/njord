package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.Import
import io.github.skrymer.njord.accounts.domain.ImportStatus
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.service.ImportFile
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.jooq.tables.references.ACCOUNT
import io.github.skrymer.njord.jooq.tables.references.IMPORT
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import org.jooq.DSLContext
import org.springframework.stereotype.Repository
import java.time.Instant
import java.time.ZoneOffset

@Repository
class JooqImportRepository(private val dsl: DSLContext) : ImportRepository {
    override fun record(
        account: Account,
        file: ImportFile,
        at: Instant,
        status: ImportStatus,
        transactions: List<ImportedTransaction>,
    ): Import {
        val id = dsl.insertInto(IMPORT)
            .set(IMPORT.ACCOUNT_ID, account.id)
            .set(IMPORT.FILE_NAME, file.name)
            .set(IMPORT.FILE, file.bytes)
            .set(IMPORT.IMPORTED_AT, at.atOffset(ZoneOffset.UTC))
            .set(IMPORT.ADDED, transactions.size)
            .set(IMPORT.STATUS, status.name)
            .returningResult(IMPORT.ID)
            .fetchSingle { checkNotNull(it.value1()) { "A stored import has an id" } }
        dsl.batchInsert(
            transactions.map { transaction ->
                dsl.newRecord(IMPORTED_TRANSACTION).apply {
                    accountId = account.id
                    importId = id
                    date = transaction.date
                    description = transaction.description
                    amount = transaction.amount.value
                    balance = transaction.balance.value
                }
            },
        ).execute()
        return Import(id, at, file.name, account, transactions.size, status)
    }

    /** Every Import's summary, without the stored file, which a list never shows. */
    override fun newestFirst(): List<Import> =
        dsl.select(IMPORT.asterisk().except(IMPORT.FILE), ACCOUNT.asterisk())
            .from(IMPORT)
            .join(ACCOUNT).on(ACCOUNT.ID.eq(IMPORT.ACCOUNT_ID))
            .orderBy(IMPORT.IMPORTED_AT.desc(), IMPORT.ID.desc())
            .fetch { row ->
                val import = row.into(IMPORT)
                Import(
                    checkNotNull(import.id) { "A stored import has an id" },
                    import.importedAt.toInstant(),
                    import.fileName,
                    row.into(ACCOUNT).toAccount(),
                    import.added,
                    ImportStatus.valueOf(import.status),
                )
            }

    override fun transactionsOf(accountId: Long): List<ImportedTransaction> =
        dsl.selectFrom(IMPORTED_TRANSACTION)
            .where(IMPORTED_TRANSACTION.ACCOUNT_ID.eq(accountId))
            .fetch { ImportedTransaction(it.date, it.description, Cents(it.amount), Cents(it.balance)) }
}
