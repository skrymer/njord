package io.github.skrymer.njord.accounts.domain

/** Two Imported transactions, by their ids, that are or could be a Transfer: money out, and into another Account. */
data class Match(val outId: Long, val intoId: Long)

/** Refuses to unpair two transactions that are in no Transfer with each other. */
class NotPaired : RuntimeException("These two transactions are no longer paired as a Transfer")
