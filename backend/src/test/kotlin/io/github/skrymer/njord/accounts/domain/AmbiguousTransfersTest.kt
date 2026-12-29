package io.github.skrymer.njord.accounts.domain

import io.github.skrymer.njord.accounts.account
import io.github.skrymer.njord.accounts.accountTransaction
import org.junit.jupiter.api.Test
import java.time.LocalDate
import kotlin.random.Random
import kotlin.test.assertEquals

/** Which unpaired transactions are left for the user to pair, and how they are grouped. */
class AmbiguousTransfersTest {
    private val everyday = account("Everyday")
    private val saver = account("Saver")
    private val rabo = account("Rabo")

    @Test
    fun `money out that fits two is one group with both, each side newest first`() {
        // Given 500.00 out of Everyday, and 500.00 into Saver a day later and into Rabo two days later
        val out = accountTransaction(everyday, DAY, -50_000)
        val intoSaver = accountTransaction(saver, DAY.plusDays(1), 50_000)
        val intoRabo = accountTransaction(rabo, DAY.plusDays(2), 50_000)

        // When the ambiguous Transfers among them are found
        val groups = ambiguousAmong(listOf(intoSaver, out, intoRabo))

        // Then there is one group, Everyday's beside Rabo's and Saver's
        assertEquals(listOf(listOf(out) to listOf(intoRabo, intoSaver)), groups.map { it.outs to it.intos })
    }

    @Test
    fun `transactions are one group only when matches join them, and the group with the newest comes first`() {
        // Given 500.00 out of Everyday that fits two, a month later the same again, and in between a pair of its own
        val (first, second) = listOf(DAY, DAY.plusMonths(1)).map { day ->
            listOf(
                accountTransaction(everyday, day, -50_000),
                accountTransaction(saver, day, 50_000),
                accountTransaction(rabo, day, 50_000),
            )
        }
        val pair = listOf(everyday to -50_000L, saver to 50_000L).map { (account, cents) ->
            accountTransaction(account, DAY.plusDays(15), cents)
        }

        // When the ambiguous Transfers among them are found
        val groups = ambiguousAmong(first + pair + second)

        // Then there are two groups, the later month's first, and the pair is in none
        assertEquals(listOf(second, first).map { it.toSet() }, groups.map { (it.outs + it.intos).toSet() })
    }

    @Test
    fun `whatever is unpaired, each transaction with two or more candidates is in one group, with every one of them`() {
        val random = Random(18)
        repeat(200) {
            // Given up to 16 transactions over a fortnight on three Accounts, of two sizes and some of zero
            val transactions = List(random.nextInt(0, 17)) {
                val account = listOf(everyday, saver, rabo).random(random)
                accountTransaction(account, DAY.plusDays(random.nextLong(0, 15)), random.nextLong(-2, 3) * 5_000)
            }

            // and the user having rejected about a third of every match two of them could be
            val rejected = transactions.flatMap { out -> transactions.map { Match(out.id, it.id) } }
                .filter { random.nextInt(3) == 0 }.toSet()
            val candidates = transactions.associateWith { one ->
                transactions.filter { other ->
                    val (out, into) = if (one.transaction.amount.value < 0) one to other else other to one
                    runCatching { Transfer(out, into) }.isSuccess && Match(out.id, into.id) !in rejected
                }.toSet()
            }

            // When the ambiguous Transfers among them are found
            val groups = ambiguousAmong(transactions, rejected)

            // Then no transaction is in two groups, and each with a choice is in one that holds all its candidates
            val listed = groups.flatMap { it.outs + it.intos }
            assertEquals(listed.distinct(), listed, "$transactions")
            for ((one, others) in candidates.filterValues { it.size > 1 }) {
                val own = groups.single { one in it.outs + it.intos }
                assertEquals(others, (own.outs + own.intos).toSet() intersect others, "$transactions")
            }
            // and none is listed that has no candidate at all
            assertEquals(emptyList(), listed.filter { candidates.getValue(it).isEmpty() }, "$transactions")
        }
    }

    /** The ambiguous Transfers among [transactions], the user having rejected no match unless a test names some. */
    private fun ambiguousAmong(transactions: List<AccountTransaction>, rejected: Set<Match> = emptySet()) =
        AmbiguousTransfers.among(transactions, rejected)

    private companion object {
        val DAY: LocalDate = LocalDate.of(2026, 12, 1)
    }
}
