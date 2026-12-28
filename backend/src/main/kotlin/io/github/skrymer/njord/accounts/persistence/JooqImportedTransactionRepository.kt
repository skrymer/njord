package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.service.ImportedTransactionRepository
import io.github.skrymer.njord.jooq.tables.records.ImportedTransactionRecord
import io.github.skrymer.njord.jooq.tables.references.ACCOUNT
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.jooq.tables.references.TRANSFER
import org.jooq.DSLContext
import org.jooq.Record
import org.jooq.impl.DSL.coalesce
import org.jooq.impl.DSL.lower
import org.springframework.stereotype.Repository
import java.time.LocalDate

@Repository
class JooqImportedTransactionRepository(private val dsl: DSLContext) : ImportedTransactionRepository {
    override fun dated(from: LocalDate, through: LocalDate): List<AccountTransaction> =
        dsl.select(IMPORTED_TRANSACTION.asterisk(), ACCOUNT.asterisk(), PARTNER_ACCOUNT.asterisk())
            .from(IMPORTED_TRANSACTION)
            .join(ACCOUNT).on(ACCOUNT.ID.eq(IMPORTED_TRANSACTION.ACCOUNT_ID))
            .leftJoin(AS_OUT).on(AS_OUT.OUT_ID.eq(IMPORTED_TRANSACTION.ID))
            .leftJoin(AS_INTO).on(AS_INTO.INTO_ID.eq(IMPORTED_TRANSACTION.ID))
            .leftJoin(PARTNER).on(PARTNER.ID.eq(coalesce(AS_OUT.INTO_ID, AS_INTO.OUT_ID)))
            .leftJoin(PARTNER_ACCOUNT).on(PARTNER_ACCOUNT.ID.eq(PARTNER.ACCOUNT_ID))
            .where(IMPORTED_TRANSACTION.DATE.between(from, through))
            .orderBy(
                IMPORTED_TRANSACTION.DATE.desc(),
                lower(ACCOUNT.NAME),
                ACCOUNT.ID,
                IMPORTED_TRANSACTION.IMPORT_ID.desc(),
                IMPORTED_TRANSACTION.ID,
            )
            .fetch { row ->
                val paired = row[PARTNER_ACCOUNT.ID] != null
                row.toAccountTransaction(transferWith = if (paired) row.into(PARTNER_ACCOUNT).toAccount() else null)
            }

    private companion object {
        /** The Transfer a transaction is the money out of, and the one it is the money into; it has one at most. */
        val AS_OUT = TRANSFER.`as`("as_out")
        val AS_INTO = TRANSFER.`as`("as_into")

        /** The Transfer's other side, and its Account. */
        val PARTNER = IMPORTED_TRANSACTION.`as`("partner")
        val PARTNER_ACCOUNT = ACCOUNT.`as`("partner_account")
    }
}

/** A stored Imported transaction with its Account, both read whole into the row. */
internal fun Record.toAccountTransaction(transferWith: Account? = null): AccountTransaction {
    val stored = into(IMPORTED_TRANSACTION)
    return AccountTransaction(
        checkNotNull(stored.id) { "A stored transaction has an id" },
        into(ACCOUNT).toAccount(),
        stored.toImportedTransaction(),
        transferWith,
    )
}

/** A stored row's Imported transaction, as the Institution reported it. */
internal fun ImportedTransactionRecord.toImportedTransaction() =
    ImportedTransaction(date, description, Cents(amount), Cents(balance))
