package io.github.skrymer.njord.accounts.domain

import io.github.skrymer.njord.accounts.account
import io.github.skrymer.njord.accounts.accountTransaction
import org.junit.jupiter.api.Test
import java.time.LocalDate
import kotlin.math.abs
import kotlin.random.Random
import kotlin.test.assertEquals

/** Which Imported transactions pair into a Transfer on their own. */
class TransferTest {
    private val everyday = account("Everyday")
    private val saver = account("Saver")
    private val rabo = account("Rabo")

    @Test
    fun `the same amount out of one Account and into another pairs`() {
        // Given 500.00 out of Everyday and 500.00 into Saver the same day
        val out = accountTransaction(everyday, DAY, -50_000)
        val into = accountTransaction(saver, DAY, 50_000)

        // When the Transfers among them are found
        val transfers = unambiguousAmong(listOf(out, into))

        // Then the two are one
        assertEquals(listOf(Transfer(out, into)), transfers)
    }

    @Test
    fun `a Transfer is out of one Account and the same amount into another, or it is refused`() {
        // Given two sides on one Account, two of different amounts, two the wrong way round, and two of zero
        val out = accountTransaction(everyday, DAY, -50_000)
        val into = accountTransaction(saver, DAY, 50_000)
        val wrong = mapOf(
            "one Account" to (out to accountTransaction(everyday, DAY, 50_000)),
            "different amounts" to (out to accountTransaction(saver, DAY, 49_999)),
            "the wrong way round" to (into to out),
            "zero" to (accountTransaction(everyday, DAY, 0) to accountTransaction(saver, DAY, 0)),
        )

        // When a Transfer is made of each
        val made = wrong.filterValues { (from, to) -> runCatching { Transfer(from, to) }.isSuccess }.keys

        // Then every one is refused
        assertEquals(emptySet(), made)
    }

    @Test
    fun `a Transfer's sides are at most 5 days apart, or it is refused saying so`() {
        // Given 500.00 out of Everyday, and 500.00 into Saver 5 or 6 days before or after it
        val out = accountTransaction(everyday, DAY, -50_000)
        val daysApart = listOf(-6L, -5L, 5L, 6L)

        // When a Transfer is made of each
        val refusals = daysApart.associateWith { days ->
            runCatching { Transfer(out, accountTransaction(saver, DAY.plusDays(days), 50_000)) }
                .exceptionOrNull()?.message
        }

        // Then only those 6 days apart are refused, with the reason
        val tooFar = "These two transactions are 6 days apart, and a Transfer's are at most 5"
        assertEquals(mapOf(-6L to tooFar, -5L to null, 5L to null, 6L to tooFar), refusals)
    }

    @Test
    fun `two transactions on the same Account never pair`() {
        // Given a purchase on Everyday and its refund there the same day
        val purchase = accountTransaction(everyday, DAY, -50_000)
        val refund = accountTransaction(everyday, DAY, 50_000)

        // When the Transfers among them are found
        val transfers = unambiguousAmong(listOf(purchase, refund))

        // Then there is none
        assertEquals(emptyList(), transfers)
    }

    @Test
    fun `two sides 5 days apart pair and 6 days apart don't, whichever comes first`() {
        // Given 500.00 out of Everyday, and 500.00 into Saver 5 or 6 days before or after it
        val out = accountTransaction(everyday, DAY, -50_000)
        val daysApart = listOf(-6L, -5L, 5L, 6L)

        // When the Transfers are found for each
        val pairing = daysApart.filter { days ->
            val into = accountTransaction(saver, DAY.plusDays(days), 50_000)
            unambiguousAmong(listOf(out, into)).isNotEmpty()
        }

        // Then only the ones 5 days apart pair
        assertEquals(listOf(-5L, 5L), pairing)
    }

    @Test
    fun `money out with two candidates on other Accounts isn't paired`() {
        // Given 500.00 out of Everyday, and 500.00 into both Saver and Rabo within 5 days
        val out = accountTransaction(everyday, DAY, -50_000)
        val intoSaver = accountTransaction(saver, DAY, 50_000)
        val intoRabo = accountTransaction(rabo, DAY.plusDays(2), 50_000)

        // When the Transfers among them are found
        val transfers = unambiguousAmong(listOf(out, intoSaver, intoRabo))

        // Then there is none, not even with the nearer one
        assertEquals(emptyList(), transfers)
    }

    @Test
    fun `money in with two candidates on other Accounts isn't paired`() {
        // Given 500.00 into Saver, and 500.00 out of both Everyday and Rabo within 5 days
        val into = accountTransaction(saver, DAY, 50_000)
        val outOfEveryday = accountTransaction(everyday, DAY, -50_000)
        val outOfRabo = accountTransaction(rabo, DAY.plusDays(2), -50_000)

        // When the Transfers among them are found
        val transfers = unambiguousAmong(listOf(into, outOfEveryday, outOfRabo))

        // Then there is none
        assertEquals(emptyList(), transfers)
    }

    @Test
    fun `two identical transfers on one day are left unpaired, as either side could go with either`() {
        // Given 500.00 out of Everyday twice, and into Saver twice, all the same day
        val transactions = List(2) { accountTransaction(everyday, DAY, -50_000) } +
            List(2) { accountTransaction(saver, DAY, 50_000) }

        // When the Transfers among them are found
        val transfers = unambiguousAmong(transactions)

        // Then there is none
        assertEquals(emptyList(), transfers)
    }

    @Test
    fun `two transactions of zero never pair`() {
        // Given a 0.00 on Everyday and one on Saver the same day
        val transactions = listOf(accountTransaction(everyday, DAY, 0), accountTransaction(saver, DAY, 0))

        // When the Transfers among them are found
        val transfers = unambiguousAmong(transactions)

        // Then there is none
        assertEquals(emptyList(), transfers)
    }

    @Test
    fun `a match the user rejected is no candidate, and its sides can still pair with another`() {
        // Given 500.00 out of Everyday, and into both Saver and Rabo, of which the user rejected Saver's
        val out = accountTransaction(everyday, DAY, -50_000)
        val intoSaver = accountTransaction(saver, DAY, 50_000)
        val intoRabo = accountTransaction(rabo, DAY.plusDays(2), 50_000)
        val rejected = setOf(Match(out.id, intoSaver.id))

        // When the Transfers are found without Rabo's side, and then with it
        val alone = unambiguousAmong(listOf(out, intoSaver), rejected)
        val withAnother = unambiguousAmong(listOf(out, intoSaver, intoRabo), rejected)

        // Then the rejected two never pair, and Everyday's pairs with Rabo's, its only candidate left
        assertEquals(emptyList(), alone)
        assertEquals(listOf(Transfer(out, intoRabo)), withAnother)
    }

    @Test
    fun `any transactions pair the same in any order, each once, and no pair is missed`() {
        val random = Random(42)
        repeat(200) {
            // Given up to 12 transactions over a fortnight on three Accounts, many of the same size, some of zero
            val transactions = List(random.nextInt(0, 13)) {
                val account = listOf(everyday, saver, rabo).random(random)
                accountTransaction(account, DAY.plusDays(random.nextLong(0, 15)), random.nextLong(-2, 3) * 5_000)
            }

            // and the user having rejected about a third of every match two of them could be
            val rejected = transactions.flatMap { out -> transactions.map { Match(out.id, it.id) } }
                .filter { random.nextInt(3) == 0 }.toSet()

            // When the Transfers among them are found, in that order and in another
            val transfers = unambiguousAmong(transactions, rejected)
            val shuffled = unambiguousAmong(transactions.shuffled(random), rejected)

            // Then the order makes no difference, no transaction is in two Transfers, and none is a rejected match
            assertEquals(transfers.toSet(), shuffled.toSet(), "$transactions")
            val paired = transfers.flatMap { listOf(it.out, it.into) }
            assertEquals(paired.distinct(), paired, "$transactions")
            assertEquals(emptySet(), transfers.map { it.match }.toSet() intersect rejected, "$transactions")
            // and the rest, looked through again as after the next Import, hold no Transfer that was missed
            val rest = transactions - paired.toSet()
            assertEquals(emptyList(), unambiguousAmong(rest, rejected), "$transactions")
        }
    }

    @Test
    fun `the Transfers of one amount are the same whether looked for among all transactions or only that amount's`() {
        val random = Random(17)
        repeat(200) {
            // Given up to 16 transactions over a fortnight on three Accounts, of two sizes and some of zero
            val transactions = List(random.nextInt(0, 17)) {
                val account = listOf(everyday, saver, rabo).random(random)
                accountTransaction(account, DAY.plusDays(random.nextLong(0, 15)), random.nextLong(-2, 3) * 5_000)
            }

            // and the user having rejected about a third of every match two of them could be
            val rejected = transactions.flatMap { out -> transactions.map { Match(out.id, it.id) } }
                .filter { random.nextInt(3) == 0 }.toSet()

            // When the Transfers are found among all of them, and among each size's alone
            val amongAll = unambiguousAmong(transactions, rejected)
            val amongEach = transactions.groupBy { abs(it.transaction.amount.value) }.values
                .flatMap { unambiguousAmong(it, rejected) }

            // Then the same ones are found
            assertEquals(amongAll.toSet(), amongEach.toSet(), "$transactions")
        }
    }

    /** The Transfers among [transactions], the user having rejected no match unless a test names some. */
    private fun unambiguousAmong(transactions: List<AccountTransaction>, rejected: Set<Match> = emptySet()) =
        Transfer.unambiguousAmong(transactions, rejected)

    private companion object {
        val DAY: LocalDate = LocalDate.of(2026, 12, 7)
    }
}
