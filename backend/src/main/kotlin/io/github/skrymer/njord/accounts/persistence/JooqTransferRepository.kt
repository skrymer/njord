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
import org.jooq.impl.DSL.select
import org.springframework.stereotype.Repository

@Repository
class JooqTransferRepository(private val dsl: DSLContext) : TransferRepository {
    override fun unpaired(): List<AccountTransaction> =
        dsl.selectAccountTransactions().where(PARTNER.ID.isNull).fetch { it.toAccountTransaction() }

    override fun unpairedLike(match: Match): List<AccountTransaction> {
        val side = IMPORTED_TRANSACTION.`as`("side")
        val size = select(abs(side.AMOUNT)).from(side).where(side.ID.eq(match.outId))
        return dsl.selectAccountTransactions()
            .where(PARTNER.ID.isNull, abs(IMPORTED_TRANSACTION.AMOUNT).eq(size))
            .fetch { it.toAccountTransaction() }
    }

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

    override fun reject(match: Match) {
        dsl.insertInto(REJECTED_MATCH)
            .set(REJECTED_MATCH.OUT_ID, match.outId)
            .set(REJECTED_MATCH.INTO_ID, match.intoId)
            .execute()
    }

    override fun rejected(): Set<Match> = dsl.selectFrom(REJECTED_MATCH).fetchSet { Match(it.outId, it.intoId) }
}
