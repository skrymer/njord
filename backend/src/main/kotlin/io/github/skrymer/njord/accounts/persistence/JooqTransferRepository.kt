package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.domain.Transfer
import io.github.skrymer.njord.accounts.service.TransferRepository
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.jooq.tables.references.REJECTED_MATCH
import io.github.skrymer.njord.jooq.tables.references.TRANSFER
import org.jooq.DSLContext
import org.jooq.impl.DSL.abs
import org.jooq.impl.DSL.name
import org.jooq.impl.DSL.select
import org.jooq.impl.DSL.selectOne
import org.jooq.impl.DSL.with
import org.springframework.stereotype.Repository

@Repository
class JooqTransferRepository(private val dsl: DSLContext) : TransferRepository {
    override fun unpaired(): List<AccountTransaction> =
        dsl.selectAccountTransactions().where(UNPAIRED).fetch { it.toAccountTransaction() }

    override fun unpairedLike(match: Match): List<AccountTransaction> {
        val side = IMPORTED_TRANSACTION.`as`("side")
        val size = select(abs(side.AMOUNT)).from(side).where(side.ID.eq(match.outId))
        return dsl.selectAccountTransactions()
            .where(UNPAIRED, abs(IMPORTED_TRANSACTION.AMOUNT).eq(size))
            .fetch { it.toAccountTransaction() }
    }

    override fun unpairedWithOpposite(): List<AccountTransaction> {
        val other = IMPORTED_TRANSACTION.`as`("other")
        val near = IMPORTED_TRANSACTION.DATE.let {
            other.DATE.between(it.minus(Transfer.MAX_DAYS_APART), it.plus(Transfer.MAX_DAYS_APART))
        }
        val opposite = selectOne().from(other).where(
            other.AMOUNT.eq(IMPORTED_TRANSACTION.AMOUNT.neg()),
            other.ACCOUNT_ID.ne(IMPORTED_TRANSACTION.ACCOUNT_ID),
            near,
        )
        // Found before their Accounts are joined, or PostgreSQL joins every unpaired transaction to them first.
        val found = name("found").fields("id").asMaterialized(
            select(IMPORTED_TRANSACTION.ID).from(IMPORTED_TRANSACTION).where(UNPAIRED).andExists(opposite),
        )
        val ids = with(found).select(found.field("id", Long::class.java)).from(found)
        return dsl.selectAccountTransactions().where(IMPORTED_TRANSACTION.ID.`in`(ids))
            .fetch { it.toAccountTransaction() }
    }

    override fun unpairedOf(match: Match): List<AccountTransaction> =
        dsl.selectAccountTransactions()
            .where(UNPAIRED, IMPORTED_TRANSACTION.ID.`in`(match.outId, match.intoId))
            .fetch { it.toAccountTransaction() }

    override fun pair(transfers: List<Transfer>) {
        dsl.batchInsert(
            transfers.map { (out, into) ->
                dsl.newRecord(TRANSFER).apply {
                    outId = out.id
                    intoId = into.id
                }
            },
        ).execute()
    }

    override fun unpair(match: Match): Boolean =
        dsl.deleteFrom(TRANSFER)
            .where(TRANSFER.OUT_ID.eq(match.outId), TRANSFER.INTO_ID.eq(match.intoId))
            .execute() > 0

    override fun reject(match: Match): Boolean =
        dsl.insertInto(REJECTED_MATCH)
            .set(REJECTED_MATCH.OUT_ID, match.outId)
            .set(REJECTED_MATCH.INTO_ID, match.intoId)
            .onConflictDoNothing()
            .execute() > 0

    override fun takeBackRejection(match: Match) {
        dsl.deleteFrom(REJECTED_MATCH)
            .where(REJECTED_MATCH.OUT_ID.eq(match.outId), REJECTED_MATCH.INTO_ID.eq(match.intoId))
            .execute()
    }

    override fun rejected(): Set<Match> = dsl.selectFrom(REJECTED_MATCH).fetchSet { Match(it.outId, it.intoId) }
}
