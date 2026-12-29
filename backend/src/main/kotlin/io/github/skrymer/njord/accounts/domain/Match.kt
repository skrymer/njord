package io.github.skrymer.njord.accounts.domain

/** Two Imported transactions, by their ids, that are or could be a Transfer: money out, and into another Account. */
data class Match(val outId: Long, val intoId: Long)

/** Refuses to pair two transactions that can't be a Transfer; its message tells the user why. */
class CannotPair(reason: String) : RuntimeException(reason)

/** Refuses to unpair two transactions that are in no Transfer with each other. */
class NotPaired : RuntimeException("These two transactions are no longer paired as a Transfer")
