package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.MonthSums
import io.github.skrymer.njord.accounts.importedTransaction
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
import java.time.YearMonth

/**
 * Where the Imported transactions of every Account are read from, on the real database. A month's sums are taken
 * over every Account in it, so each test of them has a year of its own that no other test stores into.
 */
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
    fun `a month's positive amounts and its negative ones are summed apart, across every Account`() {
        // Given a salary, a refund and two purchases in December 1998, each on an Account of its own
        store(LocalDate.of(1998, 12, 1), 500_000)
        store(LocalDate.of(1998, 12, 3), -12_345)
        store(LocalDate.of(1998, 12, 5), 2_000)
        store(LocalDate.of(1998, 12, 9), -45_000)

        // When December is summed
        val december = YearMonth.of(1998, 12)
        val sums = transactions.sumsPerMonth(december, december)

        // Then the refund is with the salary, and the purchases are together
        assertThat(sums).containsExactly(MonthSums(december, positive = Cents(502_000), negative = Cents(-57_345)))
    }

    @Test
    fun `the months summed run from the first one's first day to the last one's last, and no further`() {
        // Given a purchase on each side of both ends of October and November 1996
        store(LocalDate.of(1996, 9, 30), -1)
        store(LocalDate.of(1996, 10, 1), -20)
        store(LocalDate.of(1996, 11, 30), -300)
        store(LocalDate.of(1996, 12, 1), -4_000)

        // When the two months are summed
        val (october, november) = (10..11).map { YearMonth.of(1996, it) }
        val sums = transactions.sumsPerMonth(october, november)

        // Then each has its own purchase, and the ones outside are in neither
        assertThat(sums).containsExactlyInAnyOrder(
            MonthSums(october, positive = Cents(0), negative = Cents(-20)),
            MonthSums(november, positive = Cents(0), negative = Cents(-300)),
        )
    }

    @Test
    fun `a paired Transfer's sides are in no month's sums, each in its own month, and an unpaired one's side is`() {
        // Given 500.00 moved between Accounts over the turn of a month in 1997, and 80.00 out with no partner yet
        val out = store(LocalDate.of(1997, 11, 30), -50_000)
        val into = store(LocalDate.of(1997, 12, 1), 50_000)
        dsl.insertInto(TRANSFER).set(TRANSFER.OUT_ID, out).set(TRANSFER.INTO_ID, into).execute()
        store(LocalDate.of(1997, 12, 2), -8_000)

        // When both months are summed
        val december = YearMonth.of(1997, 12)
        val sums = transactions.sumsPerMonth(december.minusMonths(1), december)

        // Then only the 80.00 is in them
        assertThat(sums).containsExactly(MonthSums(december, positive = Cents(0), negative = Cents(-8_000)))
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
