package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.DatedAmount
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
        dsl.selectAccountTransactions()
            .where(IMPORTED_TRANSACTION.DATE.between(from, through))
            .orderBy(
                IMPORTED_TRANSACTION.DATE.desc(),
                lower(ACCOUNT.NAME),
                ACCOUNT.ID,
                IMPORTED_TRANSACTION.IMPORT_ID.desc(),
                IMPORTED_TRANSACTION.ID,
            )
            .fetch { it.toAccountTransaction() }

    override fun amountsDated(from: LocalDate, through: LocalDate): List<DatedAmount> =
        dsl.selectDatedAmounts()
            .where(IMPORTED_TRANSACTION.DATE.between(from, through))
            .fetch { (date, amount, isPaired) ->
                DatedAmount(
                    checkNotNull(date) { "A stored transaction has a date" },
                    Cents(checkNotNull(amount) { "A stored transaction has an amount" }),
                    isPaired,
                )
            }
}

/** A stored row's Imported transaction, as the Institution reported it. */
internal fun ImportedTransactionRecord.toImportedTransaction() =
    ImportedTransaction(date, description, Cents(amount), Cents(balance))
