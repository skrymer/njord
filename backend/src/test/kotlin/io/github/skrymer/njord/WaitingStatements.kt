package io.github.skrymer.njord

import org.jooq.Condition
import org.jooq.DSLContext
import org.jooq.impl.DSL

private val ACTIVITY = DSL.table(DSL.name("pg_stat_activity"))

/** Whether a statement on this database waits for a lock another transaction holds. */
fun DSLContext.isWaitingForLock(): Boolean = fetchExists(ACTIVITY, waitsForLock())

/** Cancels each statement on this database that waits for a lock, and says whether there was one. */
fun DSLContext.cancelWaiting(): Boolean {
    val pid = DSL.field(DSL.name("pid"), Int::class.java)
    return select(DSL.function("pg_cancel_backend", Boolean::class.java, pid))
        .from(ACTIVITY)
        .where(waitsForLock())
        .fetch().isNotEmpty
}

private fun waitsForLock(): Condition =
    DSL.field(DSL.name("wait_event_type"), String::class.java).eq("Lock")
        .and(DSL.field(DSL.name("datname"), String::class.java).eq(DSL.currentCatalog()))
