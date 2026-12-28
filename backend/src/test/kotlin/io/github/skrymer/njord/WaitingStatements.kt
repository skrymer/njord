package io.github.skrymer.njord

import org.awaitility.Awaitility.await
import org.jooq.Condition
import org.jooq.DSLContext
import org.jooq.impl.DSL
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.util.concurrent.Callable
import java.util.concurrent.Executors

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

/** Runs [first], and [second] on another thread until it ends or waits for [first], which then commits. */
fun DSLContext.whileUncommitted(transactions: PlatformTransactionManager, first: () -> Unit, second: () -> Unit) {
    Executors.newSingleThreadExecutor().use { other ->
        val meanwhile = TransactionTemplate(transactions).execute {
            first()
            other.submit(second).also { running -> await().until { running.isDone || isWaitingForLock() } }
        }
        meanwhile.get()
    }
}

/**
 * What [second] returns when it runs on another thread, waits for [first] and has its waiting statement cancelled.
 * [first] is rolled back after.
 */
fun <T> DSLContext.cancelledByWaiting(
    transactions: PlatformTransactionManager,
    first: () -> Unit,
    second: () -> T,
): T = Executors.newSingleThreadExecutor().use { other ->
    val cancelled = TransactionTemplate(transactions).execute { holder ->
        first()
        val running = other.submit(Callable { second() })
        await().until { cancelWaiting() }
        holder.setRollbackOnly()
        running.also { it.get() }
    }
    cancelled.get()
}

private fun waitsForLock(): Condition =
    DSL.field(DSL.name("wait_event_type"), String::class.java).eq("Lock")
        .and(DSL.field(DSL.name("datname"), String::class.java).eq(DSL.currentCatalog()))
