package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.TransferSide
import io.github.skrymer.njord.jooq.tables.references.ACCOUNT
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.jooq.tables.references.TRANSFER
import org.jooq.Condition
import org.jooq.DSLContext
import org.jooq.Record
import org.jooq.impl.DSL.coalesce
import org.jooq.impl.DSL.notExists
import org.jooq.impl.DSL.selectOne

/** The Transfer a transaction is the money out of, and the one it is the money into; it has one at most. */
private val AS_OUT = TRANSFER.`as`("as_out")
private val AS_INTO = TRANSFER.`as`("as_into")

/** The other side of a Transfer or of a rejected match, and its Account; both are null where there is none. */
internal val PARTNER = IMPORTED_TRANSACTION.`as`("partner")
internal val PARTNER_ACCOUNT = ACCOUNT.`as`("partner_account")

/** Holds for a stored Imported transaction that is neither side of a Transfer. */
internal val UNPAIRED: Condition =
    notExists(selectOne().from(TRANSFER).where(TRANSFER.OUT_ID.eq(IMPORTED_TRANSACTION.ID)))
        .andNotExists(selectOne().from(TRANSFER).where(TRANSFER.INTO_ID.eq(IMPORTED_TRANSACTION.ID)))

/** Every stored Imported transaction as [toAccountTransaction] reads it, for a query to narrow and order. */
internal fun DSLContext.selectAccountTransactions() =
    select(IMPORTED_TRANSACTION.asterisk(), ACCOUNT.asterisk(), PARTNER.asterisk(), PARTNER_ACCOUNT.asterisk())
        .from(IMPORTED_TRANSACTION)
        .join(ACCOUNT).on(ACCOUNT.ID.eq(IMPORTED_TRANSACTION.ACCOUNT_ID))
        .leftJoin(AS_OUT).on(AS_OUT.OUT_ID.eq(IMPORTED_TRANSACTION.ID))
        .leftJoin(AS_INTO).on(AS_INTO.INTO_ID.eq(IMPORTED_TRANSACTION.ID))
        .leftJoin(PARTNER).on(PARTNER.ID.eq(coalesce(AS_OUT.INTO_ID, AS_INTO.OUT_ID)))
        .leftJoin(PARTNER_ACCOUNT).on(PARTNER_ACCOUNT.ID.eq(PARTNER.ACCOUNT_ID))

/** A row of [selectAccountTransactions]. */
internal fun Record.toAccountTransaction(): AccountTransaction {
    val stored = into(IMPORTED_TRANSACTION)
    return AccountTransaction(
        checkNotNull(stored.id) { "A stored transaction has an id" },
        into(ACCOUNT).toAccount(),
        stored.toImportedTransaction(),
        transferWith = toPartner(),
    )
}

/** The row's [PARTNER] on its [PARTNER_ACCOUNT], or null when it has none. */
internal fun Record.toPartner(): TransferSide? {
    val partner = into(PARTNER)
    return partner.id?.let { id ->
        TransferSide(id, into(PARTNER_ACCOUNT).toAccount(), partner.toImportedTransaction())
    }
}
