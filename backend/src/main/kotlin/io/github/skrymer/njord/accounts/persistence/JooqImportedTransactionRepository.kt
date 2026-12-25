package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.service.ImportedTransactionRepository
import io.github.skrymer.njord.jooq.tables.records.ImportedTransactionRecord
import io.github.skrymer.njord.jooq.tables.references.ACCOUNT
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import org.jooq.DSLContext
import org.jooq.impl.DSL.lower
import org.springframework.stereotype.Repository
import java.time.LocalDate

@Repository
class JooqImportedTransactionRepository(private val dsl: DSLContext) : ImportedTransactionRepository {
    override fun dated(from: LocalDate, through: LocalDate): List<AccountTransaction> =
        dsl.select(IMPORTED_TRANSACTION.asterisk(), ACCOUNT.asterisk())
            .from(IMPORTED_TRANSACTION)
            .join(ACCOUNT).on(ACCOUNT.ID.eq(IMPORTED_TRANSACTION.ACCOUNT_ID))
            .where(IMPORTED_TRANSACTION.DATE.between(from, through))
            .orderBy(
                IMPORTED_TRANSACTION.DATE.desc(),
                lower(ACCOUNT.NAME),
                ACCOUNT.ID,
                IMPORTED_TRANSACTION.IMPORT_ID.desc(),
                IMPORTED_TRANSACTION.ID,
            )
            .fetch { row ->
                val stored = row.into(IMPORTED_TRANSACTION)
                AccountTransaction(
                    checkNotNull(stored.id) { "A stored transaction has an id" },
                    row.into(ACCOUNT).toAccount(),
                    stored.toImportedTransaction(),
                )
            }
}

/** A stored row's Imported transaction, as the Institution reported it. */
internal fun ImportedTransactionRecord.toImportedTransaction() =
    ImportedTransaction(date, description, Cents(amount), Cents(balance))
