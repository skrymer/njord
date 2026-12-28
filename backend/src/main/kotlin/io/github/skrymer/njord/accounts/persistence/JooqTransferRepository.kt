package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Transfer
import io.github.skrymer.njord.accounts.service.TransferRepository
import io.github.skrymer.njord.jooq.tables.references.TRANSFER
import org.jooq.DSLContext
import org.springframework.stereotype.Repository

@Repository
class JooqTransferRepository(private val dsl: DSLContext) : TransferRepository {
    override fun unpaired(): List<AccountTransaction> =
        dsl.selectAccountTransactions().where(PARTNER.ID.isNull).fetch { it.toAccountTransaction() }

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
