package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Match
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

/** Where the paired Transfers and the rejected matches are kept, on the real database. */
@SpringBootTest
class JooqTransferRepositoryTest {
    @Autowired
    lateinit var transfers: JooqTransferRepository

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    @Autowired
    lateinit var dsl: DSLContext

    @Test
    fun `the unpaired transactions like a match are those of its amount, in or out, whatever their date`() {
        // Given a match, its amount both in and out again on a third Account, a Transfer of it, and another amount
        val cents = nextCents()
        val out = store(-cents)
        val into = store(cents)
        val laterIn = store(cents, DAY.plusYears(1))
        val laterOut = store(-cents, DAY.plusYears(1))
        dsl.insertInto(TRANSFER).set(TRANSFER.OUT_ID, store(-cents)).set(TRANSFER.INTO_ID, store(cents)).execute()
        store(nextCents())

        // When those like the match are read
        val like = transfers.unpairedLike(Match(out, into))

        // Then they are the unpaired ones of its amount, its own two sides among them
        assertThat(like.map { it.id }).containsExactlyInAnyOrder(out, into, laterIn, laterOut)
    }

    /** Stores a transaction of [cents] on an Account of its own, and returns its id. */
    private fun store(cents: Long, date: LocalDate = DAY): Long {
        val account = accounts.storeAccount()
        imports.storeImport(account, importedTransaction(date, cents))
        return dsl.select(IMPORTED_TRANSACTION.ID).from(IMPORTED_TRANSACTION)
            .where(IMPORTED_TRANSACTION.ACCOUNT_ID.eq(account.id))
            .fetchSingle(IMPORTED_TRANSACTION.ID)!!
    }

    private companion object {
        val DAY: LocalDate = LocalDate.of(2026, 9, 14)
    }
}
