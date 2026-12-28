package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Transfer
import io.github.skrymer.njord.accounts.service.TransferRepository
import io.github.skrymer.njord.jooq.tables.references.ACCOUNT
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.jooq.tables.references.TRANSFER
import org.jooq.DSLContext
import org.jooq.impl.DSL.notExists
import org.jooq.impl.DSL.selectOne
import org.springframework.stereotype.Repository

@Repository
class JooqTransferRepository(private val dsl: DSLContext) : TransferRepository {
    override fun unpaired(): List<AccountTransaction> =
        dsl.select(IMPORTED_TRANSACTION.asterisk(), ACCOUNT.asterisk())
            .from(IMPORTED_TRANSACTION)
            .join(ACCOUNT).on(ACCOUNT.ID.eq(IMPORTED_TRANSACTION.ACCOUNT_ID))
            .where(notExists(selectOne().from(TRANSFER).where(TRANSFER.OUT_ID.eq(IMPORTED_TRANSACTION.ID))))
            .and(notExists(selectOne().from(TRANSFER).where(TRANSFER.INTO_ID.eq(IMPORTED_TRANSACTION.ID))))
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
}
