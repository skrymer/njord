package io.github.skrymer.njord.accounts.domain

import java.time.temporal.ChronoUnit
import kotlin.math.abs

/** Two Imported transactions moving money between two of the user's own Accounts: [out] of one, [into] the other. */
data class Transfer(val out: AccountTransaction, val into: AccountTransaction) {
    init {
        require(out.account.id != into.account.id) { "a Transfer is between two Accounts" }
        require(out.cents < 0) { "a Transfer's out is money out" }
        require(into.cents == -out.cents) { "a Transfer's two sides are of the same amount" }
    }

    val match: Match get() = Match(out.id, into.id)

    companion object {
        /** How many days apart a Transfer's two sides can be, as banks take a few days to pass money on. */
        private const val MAX_DAYS_APART = 5

        /**
         * The Transfers among the [unpaired] transactions whose two sides are each the other's only candidate.
         * Where there is a choice none is made: a wrong pair would hide real money from both totals. Two whose match
         * the user [rejected] aren't each other's candidates.
         */
        fun unambiguousAmong(unpaired: List<AccountTransaction>, rejected: Set<Match> = emptySet()): List<Transfer> {
            val (outs, others) = unpaired.partition { it.cents < 0 }
            val byAmount = others.groupBy { it.cents }
            val possible = outs.flatMap { out ->
                byAmount[-out.cents].orEmpty().filter { canPair(out, it) }.map { Transfer(out, it) }
            }.filterNot { it.match in rejected }
            val candidatesOf = possible.flatMap { listOf(it.out.id, it.into.id) }.groupingBy { it }.eachCount()
            return possible.filter { candidatesOf[it.out.id] == 1 && candidatesOf[it.into.id] == 1 }
        }

        private fun canPair(out: AccountTransaction, into: AccountTransaction) =
            into.account.id != out.account.id &&
                abs(ChronoUnit.DAYS.between(out.transaction.date, into.transaction.date)) <= MAX_DAYS_APART

        private val AccountTransaction.cents get() = transaction.amount.value
    }
}
