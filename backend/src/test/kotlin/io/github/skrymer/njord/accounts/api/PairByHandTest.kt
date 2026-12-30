package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.nextCents
import io.github.skrymer.njord.accounts.pairBetween
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.service.TransferRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.cancelledByWaiting
import io.github.skrymer.njord.whileUncommitted
import org.assertj.core.api.Assertions.assertThat
import org.jooq.DSLContext
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult
import org.springframework.transaction.PlatformTransactionManager
import java.time.LocalDate
import java.util.concurrent.atomic.AtomicReference

/** The user pairing two transactions, or saying they are "Not a transfer", as a month's transactions then show it. */
@SpringBootTest
@AutoConfigureMockMvc
class PairByHandTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    @Autowired
    lateinit var transfers: TransferRepository

    @Autowired
    lateinit var dsl: DSLContext

    @Autowired
    lateinit var transactions: PlatformTransactionManager

    @Test
    fun `pairing one of two candidates makes the two a Transfer, and leaves the other in none`() {
        // Given 500.00 out of Everyday that fits both Saver's and Rabo's money in
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val rabo = accounts.storeAccount()
        val cents = nextCents()
        store(everyday, -cents)
        store(saver, cents, DAY.plusDays(1))
        store(rabo, cents, DAY.plusDays(2))

        // When the user pairs Everyday's with Saver's
        val result = pair(everyday, saver)

        // Then those two are a Transfer, and Rabo's is in none
        assertThat(result).hasStatus(200)
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
        assertThat(partnersOf(saver)).containsExactly(everyday.id)
        assertThat(partnersOf(rabo)).isEmpty()
    }

    @Test
    fun `pairing two pairs at once the two that leaves as each other's only candidate, and answers with them`() {
        // Given the same amount out of Everyday and out of Joint, each fitting both Saver's and Rabo's money in
        val everyday = accounts.storeAccount()
        val joint = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val rabo = accounts.storeAccount()
        val cents = nextCents()
        store(everyday, -cents)
        store(joint, -cents)
        store(saver, cents, DAY.plusDays(1))
        store(rabo, cents, DAY.plusDays(2))

        // When the user pairs Everyday's with Saver's
        val result = pair(everyday, saver)

        // Then Joint's is paired with Rabo's, and the answer names each side's Account and date
        assertThat(partnersOf(joint)).containsExactly(rabo.id)
        assertThat(result).bodyJson().extractingPath("$.thenPaired[*].out.account.name").asArray()
            .containsExactly(joint.name)
        assertThat(result).bodyJson().extractingPath("$.thenPaired[*].into.account.name").asArray()
            .containsExactly(rabo.name)
        assertThat(result).bodyJson().extractingPath("$.thenPaired[*]..date").asArray()
            .containsExactly("2026-10-14", "2026-10-16")
    }

    @Test
    fun `two transactions that can't be a Transfer are refused as a conflict, and stay unpaired`() {
        // Given money out of Everyday, and into Saver 6 days later, of another amount, or picked the wrong way round
        val cents = nextCents()
        val cases = mapOf<String, (Account, Account) -> Pair<Account, Account>>(
            "6 days apart" to { from, to -> store(to, cents, DAY.plusDays(6)); from to to },
            "another amount" to { from, to -> store(to, cents + 1); from to to },
            "the wrong way round" to { from, to -> store(to, cents); to to from },
        )

        for ((case, arrange) in cases) {
            val everyday = accounts.storeAccount()
            val saver = accounts.storeAccount()
            store(everyday, -cents)
            val (from, to) = arrange(everyday, saver)

            // When the user pairs the two
            val result = pair(from, to)

            // Then it is a conflict that gives its reason, and neither is in a Transfer
            assertThat(result).describedAs(case).hasStatus(409)
            assertThat(result).describedAs(case).bodyJson().extractingPath("$.detail").asString().isNotBlank()
            assertThat(partnersOf(everyday) + partnersOf(saver)).describedAs(case).isEmpty()
        }
    }

    @Test
    fun `pairing two of which one is paired already or no longer held is a conflict, saying so, and changes nothing`() {
        // Given money out of Everyday that fits both Saver's and Rabo's money in, whose Import can be undone
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val rabo = accounts.storeAccount()
        val cents = nextCents()
        store(everyday, -cents)
        store(saver, cents)
        val raboImport = store(rabo, cents)
        val (out, into, other) = listOf(everyday, saver, rabo).map(::transactionOf)

        // When the user pairs Everyday's with Saver's twice, then with Rabo's before and after Rabo's Import is undone
        val first = pair(out, into)
        val again = pair(out, into)
        val taken = pair(out, other)
        mvc.requestUndo(raboImport.id)
        val undone = pair(out, other)

        // Then only the first pairs, and each later one is a conflict that says why
        assertThat(first).hasStatus(200)
        for (refused in listOf(again, taken, undone)) {
            assertThat(refused).hasStatus(409)
            assertThat(refused).bodyJson().extractingPath("$.detail")
                .isEqualTo("One of these two transactions is already paired, or its Import was undone")
        }
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
    }

    @Test
    fun `rejecting one of two matches pairs the other at once, and answers with it`() {
        // Given 500.00 out of Everyday that fits both Saver's and Rabo's money in
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val rabo = accounts.storeAccount()
        val cents = nextCents()
        store(everyday, -cents)
        store(saver, cents, DAY.plusDays(1))
        store(rabo, cents, DAY.plusDays(2))

        // When the user says Everyday's and Saver's are not a transfer
        val result = reject(transactionOf(everyday), transactionOf(saver))

        // Then Everyday's is paired with Rabo's, which the answer names, and Saver's is in no Transfer
        assertThat(result).hasStatus(200)
        assertThat(partnersOf(everyday)).containsExactly(rabo.id)
        assertThat(partnersOf(saver)).isEmpty()
        assertThat(result).bodyJson().extractingPath("$.thenPaired[*]..name").asArray()
            .containsExactly(everyday.name, rabo.name)
    }

    @Test
    fun `pairing two whose match was rejected pairs them, and takes the rejection back`() {
        for (unpairing in listOf(false, true)) {
            // Given a match the user rejected, by "Not a transfer" or by unpairing it, neither side having another
            val (everyday, saver) = List(2) { accounts.storeAccount() }
            val cents = nextCents()
            store(everyday, -cents)
            store(saver, cents)
            val match = Match(transactionOf(everyday), transactionOf(saver))
            if (unpairing) {
                pair(match.outId, match.intoId)
                mvc.requestUnpair(match)
            } else {
                reject(match.outId, match.intoId)
            }
            assertThat(partnersOf(everyday)).isEmpty()
            assertThat(transfers.rejected()).contains(match)

            // When the user pairs the two after all
            val result = pair(match.outId, match.intoId)

            // Then they are a Transfer, and their match is rejected no more
            assertThat(result).hasStatus(200)
            assertThat(partnersOf(everyday)).containsExactly(saver.id)
            assertThat(transfers.rejected()).doesNotContain(match)
        }
    }

    @Test
    fun `rejecting a match that is paired, rejected already or no match at all is a conflict, and changes nothing`() {
        // Given Everyday's paired with Saver's, Joint's and Rabo's rejected, and Holiday's of an amount of its own
        val (everyday, saver, joint, rabo, holiday) = List(5) { accounts.storeAccount() }
        store(holiday, nextCents())
        val paired = nextCents()
        store(everyday, -paired)
        store(saver, paired)
        pair(everyday, saver)
        val rejected = nextCents()
        store(joint, -rejected)
        store(rabo, rejected)
        reject(transactionOf(joint), transactionOf(rabo))

        for ((from, to) in listOf(everyday to saver, joint to rabo, joint to holiday)) {
            // When the user rejects the match of the two
            val match = Match(transactionOf(from), transactionOf(to))
            val before = transfers.rejected()
            val result = reject(match.outId, match.intoId)

            // Then it is a conflict, and the rejected matches and the pair are as they were
            assertThat(result).describedAs("$match").hasStatus(409)
            assertThat(transfers.rejected()).describedAs("$match").isEqualTo(before)
            assertThat(partnersOf(everyday)).describedAs("$match").containsExactly(saver.id)
        }
    }

    @Test
    fun `a rejected match is on both its transactions, whatever the month of the other, until either is paired`() {
        // Given money out of Everyday on October's last day that fits Saver's in November, which the user rejected
        val (everyday, saver, rabo) = List(3) { accounts.storeAccount() }
        val cents = nextCents()
        val lastOfOctober = LocalDate.of(2026, 10, 31)
        store(everyday, -cents, lastOfOctober)
        store(saver, cents, lastOfOctober.plusDays(1))
        val out = mvc.transactionsOf(everyday, "2026-10").single()
        val into = mvc.transactionsOf(saver, "2026-11").single()
        reject(out, into)

        // When the months are read, and again once Everyday's is paired with Rabo's, imported since
        val rejected = mvc.rejectedMatchesOf(everyday, "2026-10") to mvc.rejectedMatchesOf(saver, "2026-11")
        mvc.importInto(rabo, importedTransaction(lastOfOctober, cents))
        val later = mvc.rejectedMatchesOf(everyday, "2026-10") + mvc.rejectedMatchesOf(saver, "2026-11")

        // Then each names the other, and later neither does
        assertThat(rejected).isEqualTo(listOf(into) to listOf(out))
        assertThat(mvc.partnersOf(everyday, "2026-10")).containsExactly(rabo.id)
        assertThat(later).isEmpty()
    }

    @Test
    fun `a rejected match is no longer on its money out once its money in is paired with another`() {
        // Given money out of Everyday and into Saver whose match the user rejected
        val (everyday, saver, rabo) = List(3) { accounts.storeAccount() }
        val cents = nextCents()
        store(everyday, -cents)
        store(saver, cents)
        val into = transactionOf(saver)
        reject(transactionOf(everyday), into)
        val rejected = mvc.rejectedMatchesOf(everyday, MONTH)

        // When an Import brings money out of Rabo, which only Saver's fits, so njord pairs the two
        mvc.importInto(rabo, importedTransaction(DAY, -cents))

        // Then Everyday's has the match no more
        assertThat(rejected).containsExactly(into)
        assertThat(partnersOf(rabo)).containsExactly(saver.id)
        assertThat(mvc.rejectedMatchesOf(everyday, MONTH)).isEmpty()
    }

    @Test
    fun `picking another candidate while a pick runs is a conflict, and the first pick stands`() {
        // Given money out of Everyday that fits both Saver's and Rabo's money in
        val (everyday, saver, rabo) = List(3) { accounts.storeAccount() }
        val cents = nextCents()
        store(everyday, -cents)
        store(saver, cents)
        store(rabo, cents)
        val (out, into, other) = listOf(everyday, saver, rabo).map(::transactionOf)

        // When the user pairs it with Saver's, and with Rabo's before that has committed
        val second = AtomicReference<MvcTestResult>()
        dsl.whileUncommitted(transactions, { pair(out, into) }) { second.set(pair(out, other)) }

        // Then the second is a conflict, and it is paired with Saver's
        assertThat(second.get()).hasStatus(409)
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
    }

    @Test
    fun `rejecting a match while a pick pairs it is a conflict, and the pick stands`() {
        // Given money out of Everyday that fits both Saver's and Rabo's money in
        val (everyday, saver, rabo) = List(3) { accounts.storeAccount() }
        val cents = nextCents()
        store(everyday, -cents)
        store(saver, cents)
        store(rabo, cents)
        val match = Match(transactionOf(everyday), transactionOf(saver))

        // When the user pairs it with Saver's, and rejects that match before the pick has committed
        val second = AtomicReference<MvcTestResult>()
        dsl.whileUncommitted(transactions, { pair(match.outId, match.intoId) }) {
            second.set(reject(match.outId, match.intoId))
        }

        // Then the rejection is a conflict, the two are paired, and the match isn't rejected
        assertThat(second.get()).hasStatus(409)
        assertThat(partnersOf(everyday)).containsExactly(saver.id)
        assertThat(transfers.rejected()).doesNotContain(match)
    }

    @Test
    fun `a pick or a rejection whose own pairing fails changes nothing`() {
        for ((case, act) in listOf<Pair<String, (Long, Long) -> MvcTestResult>>("pick" to ::pair, "no" to ::reject)) {
            // Given Everyday's fitting Saver's and Rabo's, and for a pick Joint's, which it leaves only Rabo's to fit
            val (everyday, saver, rabo, joint, rival) = List(5) { accounts.storeAccount() }
            val cents = nextCents()
            store(everyday, -cents)
            store(saver, cents)
            store(rabo, cents)
            if (case == "pick") store(joint, -cents)
            val match = Match(transactionOf(everyday), transactionOf(saver))

            // When njord can't pair Rabo's, as another transaction is pairing it and PostgreSQL cancels the wait
            val result = dsl.cancelledByWaiting(
                transactions,
                first = {
                    store(rival, -cents)
                    transfers.pairBetween(rabo, rival)
                },
                second = { act(match.outId, match.intoId) },
            )

            // Then it failed, nothing is paired, and no match is rejected
            assertThat(result).describedAs(case).hasFailed()
            assertThat(partnersOf(everyday) + partnersOf(saver) + partnersOf(rabo)).describedAs(case).isEmpty()
            assertThat(transfers.rejected()).describedAs(case).doesNotContain(match)
        }
    }

    private fun reject(out: Long, into: Long) = mvc.requestReject(Match(out, into))

    private fun store(account: Account, cents: Long, date: LocalDate = DAY) =
        imports.storeImport(account, importedTransaction(date, cents))

    /** Pairs the one transaction [from] holds with the one [to] holds, as the review sheet does. */
    private fun pair(from: Account, to: Account) = pair(transactionOf(from), transactionOf(to))

    private fun pair(out: Long, into: Long) = mvc.requestPair(Match(out, into))

    private fun transactionOf(account: Account) = mvc.transactionsOf(account, MONTH).single()

    private fun partnersOf(account: Account) = mvc.partnersOf(account, MONTH)

    private companion object {
        const val MONTH = "2026-10"

        /** Mid-month, so 6 days either side stay in [MONTH]. */
        val DAY: LocalDate = LocalDate.of(2026, 10, 14)
    }
}
