package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.MonthSums
import io.github.skrymer.njord.accounts.domain.TransferSide
import io.github.skrymer.njord.accounts.service.ImportedTransactionRepository
import io.github.skrymer.njord.jooq.tables.records.ImportedTransactionRecord
import io.github.skrymer.njord.jooq.tables.references.ACCOUNT
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.jooq.tables.references.REJECTED_MATCH
import io.github.skrymer.njord.jooq.tables.references.TRANSFER
import org.jooq.Condition
import org.jooq.DSLContext
import org.jooq.DatePart
import org.jooq.impl.DSL.coalesce
import org.jooq.impl.DSL.lower
import org.jooq.impl.DSL.notExists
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

    override fun rejectedMatches(from: LocalDate, through: LocalDate): Map<Long, List<TransferSide>> {
        val sides = listOf(REJECTED_MATCH.OUT_ID, REJECTED_MATCH.INTO_ID)
        return dsl.select(IMPORTED_TRANSACTION.ID, PARTNER.asterisk(), PARTNER_ACCOUNT.asterisk())
            .from(REJECTED_MATCH)
            .join(IMPORTED_TRANSACTION).on(IMPORTED_TRANSACTION.ID.`in`(sides))
            .join(PARTNER).on(PARTNER.ID.`in`(sides), PARTNER.ID.ne(IMPORTED_TRANSACTION.ID))
            .join(PARTNER_ACCOUNT).on(PARTNER_ACCOUNT.ID.eq(PARTNER.ACCOUNT_ID))
            .where(IMPORTED_TRANSACTION.DATE.between(from, through), NEITHER_SIDE_PAIRED)
            .orderBy(PARTNER.DATE.desc(), PARTNER.ID.desc())
            .fetch { row -> row[IMPORTED_TRANSACTION.ID]!! to row.toPartner()!! }
            .groupBy({ it.first }, { it.second })
    }

    override fun sumsPerMonth(from: YearMonth, through: YearMonth): List<MonthSums> {
        val month = trunc(IMPORTED_TRANSACTION.DATE, DatePart.MONTH)
        val positive = sumWhere(IMPORTED_TRANSACTION.AMOUNT.gt(0))
        val negative = sumWhere(IMPORTED_TRANSACTION.AMOUNT.lt(0))
        return dsl.select(month, positive, negative)
            .from(IMPORTED_TRANSACTION)
            .where(IMPORTED_TRANSACTION.DATE.between(from.atDay(1), through.atEndOfMonth()), UNPAIRED)
            .groupBy(month)
            .fetch { (month, positive, negative) ->
                MonthSums(YearMonth.from(month), Cents(positive.longValueExact()), Cents(negative.longValueExact()))
            }
    }

    /** The sum of the amounts [condition] holds for; zero where it holds for none. */
    private fun sumWhere(condition: Condition) =
        coalesce(sum(IMPORTED_TRANSACTION.AMOUNT).filterWhere(condition), BigDecimal.ZERO)

    private companion object {
        /** Holds for a rejected match whose money out and money in are both in no Transfer. */
        val NEITHER_SIDE_PAIRED: Condition = notExists(
            selectOne().from(TRANSFER)
                .where(TRANSFER.OUT_ID.eq(REJECTED_MATCH.OUT_ID).or(TRANSFER.INTO_ID.eq(REJECTED_MATCH.INTO_ID))),
        )
    }
}

/** A stored row's Imported transaction, as the Institution reported it. */
internal fun ImportedTransactionRecord.toImportedTransaction() =
    ImportedTransaction(date, description, Cents(amount), Cents(balance))
