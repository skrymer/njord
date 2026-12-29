package io.github.skrymer.njord.accounts.domain

import java.time.temporal.ChronoUnit
import kotlin.math.abs

/** Two Imported transactions moving money between two of the user's own Accounts: [out] of one, [into] the other. */
data class Transfer(val out: AccountTransaction, val into: AccountTransaction) {
    init {
        val days = daysApart(out, into)
        val misfit = when {
            out.account.id == into.account.id -> "These two transactions are on the same Account"
            out.cents >= 0 -> "The first of these two transactions isn't money out"
            into.cents != -out.cents -> "These two transactions aren't of the same amount, one out and one in"
            days > MAX_DAYS_APART ->
                "These two transactions are $days days apart, and a Transfer's are at most $MAX_DAYS_APART"
            else -> null
        }
        if (misfit != null) throw CannotPair(misfit)
    }

    val match: Match get() = Match(out.id, into.id)

    companion object {
        /** How many days apart a Transfer's two sides can be, as banks take a few days to pass money on. */
        const val MAX_DAYS_APART = 5

        /** The Transfer of [match]'s two, which must both be among the [unpaired] transactions still. */
        fun of(match: Match, unpaired: List<AccountTransaction>): Transfer {
            val (out, into) = listOf(match.outId, match.intoId).map { id ->
                unpaired.find { it.id == id }
                    ?: throw CannotPair("One of these two transactions is already paired, or its Import was undone")
            }
            return Transfer(out, into)
        }

        /**
         * The Transfers among the [unpaired] transactions whose two sides are each the other's only candidate.
         * Where there is a choice none is made: a wrong pair would hide real money from both totals. Two whose match
         * the user [rejected] aren't each other's candidates.
         */
        fun unambiguousAmong(unpaired: List<AccountTransaction>, rejected: Set<Match>): List<Transfer> {
            val possible = possibleAmong(unpaired, rejected)
            val candidatesOf = possible.flatMap { listOf(it.out.id, it.into.id) }.groupingBy { it }.eachCount()
            return possible.filter { candidatesOf[it.out.id] == 1 && candidatesOf[it.into.id] == 1 }
        }

        /** Every Transfer two of the [unpaired] transactions could be, but for the matches the user [rejected]. */
        internal fun possibleAmong(unpaired: List<AccountTransaction>, rejected: Set<Match>): List<Transfer> {
            val (outs, others) = unpaired.partition { it.cents < 0 }
            val byAmount = others.groupBy { it.cents }
            return outs.flatMap { out ->
                byAmount[-out.cents].orEmpty().filter { canPair(out, it) }.map { Transfer(out, it) }
            }.filterNot { it.match in rejected }
        }

        private fun canPair(out: AccountTransaction, into: AccountTransaction) =
            into.account.id != out.account.id && daysApart(out, into) <= MAX_DAYS_APART

        private fun daysApart(out: AccountTransaction, into: AccountTransaction) =
            abs(ChronoUnit.DAYS.between(out.transaction.date, into.transaction.date))

        private val AccountTransaction.cents get() = transaction.amount.value
    }
}
