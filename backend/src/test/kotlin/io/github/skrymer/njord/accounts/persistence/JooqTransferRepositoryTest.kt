package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.domain.Transfer
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.nextCents
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.jooq.tables.references.REJECTED_MATCH
import io.github.skrymer.njord.jooq.tables.references.TRANSFER
import org.assertj.core.api.Assertions.assertThat
import org.jooq.DSLContext
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import java.time.LocalDate
import kotlin.random.Random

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

    @Test
    fun `the unpaired transactions that could pair have their amount the other way on another Account in 5 days`() {
        // Given money out that fits money in 5 days before and after it
        val fitting = nextCents().let { listOf(store(-it), store(it, DAY.minusDays(5)), store(it, DAY.plusDays(5))) }

        // and money that only fits what is 6 days off, on its own Account, of the same sign, or in a Transfer
        val tooFar = nextCents().let { listOf(store(-it), store(it, DAY.plusDays(6)), store(it, DAY.minusDays(6))) }
        val refund = nextCents().let { cents ->
            val account = accounts.storeAccount()
            imports.storeImport(account, importedTransaction(DAY, cents))
            store(-cents, account = account)
        }
        val sameSign = nextCents().let { listOf(store(-it), store(-it)) }
        val paired = nextCents().let { listOf(store(-it), store(it)) }
        dsl.insertInto(TRANSFER).set(TRANSFER.OUT_ID, paired.first()).set(TRANSFER.INTO_ID, paired.last()).execute()

        // When those that could pair are read
        val own = fitting + tooFar + refund + sameSign + paired
        val couldPair = transfers.unpairedWithOpposite().map { it.id }.filter { it in own }

        // Then only the first three are
        assertThat(couldPair).containsExactlyInAnyOrderElementsOf(fitting)
    }

    @Test
    fun `two that fit could pair however old they are`() {
        // Given money out and money in that fit, from twenty years before the other tests' rows
        val longAgo = DAY.minusYears(20)
        val own = nextCents().let { listOf(store(-it, longAgo), store(it, longAgo.plusDays(1))) }

        // When those that could pair are read
        val couldPair = transfers.unpairedWithOpposite().map { it.id }

        // Then both are among them
        assertThat(couldPair).containsAll(own)
    }

    @Test
    fun `whatever is unpaired, every transaction that fits another as a Transfer could pair`() {
        val random = Random(18)
        repeat(20) {
            // Given 20 transactions over 12 days on three Accounts, of two amounts, in or out, and some of zero
            val own = List(3) { accounts.storeAccount() }
            val sizes = listOf(nextCents(), nextCents(), 0)
            val rows = List(20) {
                importedTransaction(DAY.plusDays(random.nextLong(0, 12)), sizes.random(random) * random.nextLong(-1, 2))
            }
            rows.groupBy { own.random(random) }.forEach { (account, its) ->
                imports.storeImport(account, *its.toTypedArray())
            }
            val unpaired = transfers.unpaired().filter { it.account in own }
            val fitting = unpaired.filter { one ->
                unpaired.any { other -> isTransfer(one, other) || isTransfer(other, one) }
            }

            // When those that could pair are read
            val couldPair = transfers.unpairedWithOpposite().map { it.id }

            // Then each one the domain finds a Transfer for is among them
            assertThat(couldPair).containsAll(fitting.map { it.id })
        }
    }

    private fun isTransfer(out: AccountTransaction, into: AccountTransaction) =
        runCatching { Transfer(out, into) }.isSuccess

    @Test
    fun `taking back a rejection leaves the other rejected matches of its two`() {
        // Given money out and money in rejected with each other, and each with another
        val cents = nextCents()
        val (out, otherOut) = List(2) { store(-cents) }
        val (into, otherIn) = List(2) { store(cents) }
        val others = listOf(Match(out, otherIn), Match(otherOut, into))
        for ((outId, intoId) in others + Match(out, into)) {
            dsl.insertInto(REJECTED_MATCH)
                .set(REJECTED_MATCH.OUT_ID, outId).set(REJECTED_MATCH.INTO_ID, intoId).execute()
        }

        // When the rejection of the first two is taken back
        transfers.takeBackRejection(Match(out, into))

        // Then only the other two are left
        val left = dsl.selectFrom(REJECTED_MATCH).where(REJECTED_MATCH.OUT_ID.`in`(out, otherOut))
            .fetch { Match(it.outId, it.intoId) }
        assertThat(left).containsExactlyInAnyOrderElementsOf(others)
    }

    /** Stores a transaction of [cents] on [account], one of its own unless a test names it, and returns its id. */
    private fun store(cents: Long, date: LocalDate = DAY, account: Account = accounts.storeAccount()): Long {
        imports.storeImport(account, importedTransaction(date, cents))
        return dsl.select(IMPORTED_TRANSACTION.ID).from(IMPORTED_TRANSACTION)
            .where(IMPORTED_TRANSACTION.ACCOUNT_ID.eq(account.id), IMPORTED_TRANSACTION.AMOUNT.eq(cents))
            .fetchSingle(IMPORTED_TRANSACTION.ID)!!
    }

    private companion object {
        val DAY: LocalDate = LocalDate.of(2026, 9, 14)
    }
}
