package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.MonthSums
import io.github.skrymer.njord.accounts.service.ImportedTransactionRepository
import io.github.skrymer.njord.jooq.tables.records.ImportedTransactionRecord
import io.github.skrymer.njord.jooq.tables.references.ACCOUNT
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.jooq.tables.references.TRANSFER
import org.jooq.Condition
import org.jooq.DSLContext
import org.jooq.DatePart
import org.jooq.impl.DSL.coalesce
import org.jooq.impl.DSL.lower
import org.jooq.impl.DSL.selectOne
import org.jooq.impl.DSL.sum
import org.jooq.impl.DSL.trunc
import org.springframework.stereotype.Repository
import java.math.BigDecimal
import java.time.LocalDate
import java.time.YearMonth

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

    override fun sumsPerMonth(from: YearMonth, through: YearMonth): List<MonthSums> {
        val month = trunc(IMPORTED_TRANSACTION.DATE, DatePart.MONTH)
        val positive = sumWhere(IMPORTED_TRANSACTION.AMOUNT.gt(0))
        val negative = sumWhere(IMPORTED_TRANSACTION.AMOUNT.lt(0))
        return dsl.select(month, positive, negative)
            .from(IMPORTED_TRANSACTION)
            .where(IMPORTED_TRANSACTION.DATE.between(from.atDay(1), through.atEndOfMonth()))
            .andNotExists(selectOne().from(TRANSFER).where(TRANSFER.OUT_ID.eq(IMPORTED_TRANSACTION.ID)))
            .andNotExists(selectOne().from(TRANSFER).where(TRANSFER.INTO_ID.eq(IMPORTED_TRANSACTION.ID)))
            .groupBy(month)
            .fetch { (month, positive, negative) ->
                MonthSums(YearMonth.from(month), Cents(positive.longValueExact()), Cents(negative.longValueExact()))
            }
    }

    /** The sum of the amounts [condition] holds for; zero where it holds for none. */
    private fun sumWhere(condition: Condition) =
        coalesce(sum(IMPORTED_TRANSACTION.AMOUNT).filterWhere(condition), BigDecimal.ZERO)
}

/** A stored row's Imported transaction, as the Institution reported it. */
internal fun ImportedTransactionRecord.toImportedTransaction() =
    ImportedTransaction(date, description, Cents(amount), Cents(balance))
