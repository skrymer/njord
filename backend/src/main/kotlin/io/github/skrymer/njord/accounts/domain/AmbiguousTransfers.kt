package io.github.skrymer.njord.accounts.domain

/** Unpaired transactions of one amount that could be Transfers in more than one way: every one [possible]. */
data class AmbiguousTransfers(val possible: List<Transfer>) {
    init {
        require(possible.size > 1) { "Ambiguous Transfers are more than one, not ${possible.size}" }
    }

    /** What each of them is for, as a size: the money in. */
    val amount: Cents get() = possible.first().into.transaction.amount

    /** The money out, newest first. */
    val outs: List<AccountTransaction> = possible.map { it.out }.distinct().sortedWith(NEWEST_FIRST)

    /** The money in, newest first. */
    val intos: List<AccountTransaction> = possible.map { it.into }.distinct().sortedWith(NEWEST_FIRST)

    /** The transactions [one] of these could be paired with. */
    fun candidatesOf(one: AccountTransaction): List<AccountTransaction> =
        possible.mapNotNull { (out, into) -> if (one == out) into else out.takeIf { one == into } }

    companion object {
        private val NEWEST_FIRST =
            compareByDescending<AccountTransaction> { it.transaction.date }.thenByDescending { it.id }

        /**
         * The groups among the [unpaired] transactions, each of those that matches join, the one with the newest
         * transaction first. Two whose match the user [rejected] aren't each other's candidates.
         */
        fun among(unpaired: List<AccountTransaction>, rejected: Set<Match>): List<AmbiguousTransfers> =
            joined(Transfer.possibleAmong(unpaired, rejected))
                .filter { it.size > 1 }
                .map(::AmbiguousTransfers)
                .sortedWith(compareBy(NEWEST_FIRST) { group -> (group.outs + group.intos).minWith(NEWEST_FIRST) })

        /** Splits [possible] into those that share a transaction, directly or through others. */
        private fun joined(possible: List<Transfer>): List<List<Transfer>> {
            val ofOut = possible.groupBy { it.out.id }
            val ofInto = possible.groupBy { it.into.id }
            val left = possible.toMutableSet()
            return possible.mapNotNull { first ->
                if (!left.remove(first)) return@mapNotNull null
                val group = mutableListOf(first)
                var at = 0
                while (at < group.size) {
                    val (out, into) = group[at++]
                    group += (ofOut.getValue(out.id) + ofInto.getValue(into.id)).filter { left.remove(it) }
                }
                group
            }
        }
    }
}
