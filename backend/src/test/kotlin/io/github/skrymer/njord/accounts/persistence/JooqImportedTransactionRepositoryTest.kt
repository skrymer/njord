package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.DatedAmount
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.nextCents
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.jooq.tables.references.TRANSFER
import org.assertj.core.api.Assertions.assertThat
import org.jooq.DSLContext
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import java.time.LocalDate

/** Where the Imported transactions of every Account are read from, on the real database. */
@SpringBootTest
class JooqImportedTransactionRepositoryTest {
    @Autowired
    lateinit var transactions: JooqImportedTransactionRepository

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    @Autowired
    lateinit var dsl: DSLContext

    @Test
    fun `the amounts within a range are every Account's, its first and last day's too, each paired or not`() {
        // Given a transaction on each side of both ends of September, and a Transfer within it
        val first = LocalDate.of(2026, 9, 1)
        val last = LocalDate.of(2026, 9, 30)
        val (before, onFirst, onLast, after) = List(4) { nextCents() }
        val moved = nextCents()
        store(first.minusDays(1), before)
        store(first, onFirst)
        store(last, -onLast)
        store(last.plusDays(1), after)
        dsl.insertInto(TRANSFER)
            .set(TRANSFER.OUT_ID, store(first.plusDays(1), -moved))
            .set(TRANSFER.INTO_ID, store(first.plusDays(3), moved))
            .execute()

        // When September's amounts are read
        val amounts = transactions.amountsDated(first, last)

        // Then they are those from its first day through its last, and only the Transfer's two sides are paired
        val own = setOf(before, onFirst, onLast, after, moved).flatMap { listOf(Cents(it), Cents(-it)) }
        assertThat(amounts.filter { it.amount in own }).containsExactlyInAnyOrder(
            DatedAmount(first, Cents(onFirst), isPaired = false),
            DatedAmount(last, Cents(-onLast), isPaired = false),
            DatedAmount(first.plusDays(1), Cents(-moved), isPaired = true),
            DatedAmount(first.plusDays(3), Cents(moved), isPaired = true),
        )
    }

    /** Stores a transaction of [cents] on an Account of its own, and returns its id. */
    private fun store(date: LocalDate, cents: Long): Long {
        val account = accounts.storeAccount()
        imports.storeImport(account, importedTransaction(date, cents))
        return dsl.select(IMPORTED_TRANSACTION.ID).from(IMPORTED_TRANSACTION)
            .where(IMPORTED_TRANSACTION.ACCOUNT_ID.eq(account.id))
            .fetchSingle(IMPORTED_TRANSACTION.ID)!!
    }
}
