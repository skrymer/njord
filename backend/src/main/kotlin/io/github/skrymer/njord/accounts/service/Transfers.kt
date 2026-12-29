package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.AmbiguousTransfers
import io.github.skrymer.njord.accounts.domain.CannotPair
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.domain.NotPaired
import io.github.skrymer.njord.accounts.domain.Transfer
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/** Pairs Transfers on their own, and unpairs the ones the user says are none. */
@Service
class Transfers(private val accounts: AccountRepository, private val transfers: TransferRepository) {
    /**
     * Pairs the unambiguous Transfers among every Account's unpaired transactions; those already paired stay so. For
     * a caller that holds every Account locked, so no other brings or pairs a candidate meanwhile.
     */
    fun pairUnambiguous() = pairUnambiguousAmong(transfers.unpaired())

    /** The transactions left for the user to pair, across every Account and all held history. */
    fun ambiguous(): List<AmbiguousTransfers> =
        AmbiguousTransfers.among(transfers.unpairedWithOpposite(), transfers.rejected())

    /**
     * Pairs the two transactions of this [match], which the user picked, into a Transfer, taking back a rejection of
     * it. Returns the Transfers njord then paired itself, as that left them unambiguous.
     */
    @Transactional
    fun pair(match: Match): List<Transfer> {
        accounts.allLocked()
        transfers.pair(listOf(Transfer.of(match, transfers.unpairedOf(match))))
        transfers.takeBackRejection(match)
        return pairUnambiguousAmong(transfers.unpairedLike(match))
    }

    /**
     * Remembers that this [match] is "Not a transfer", as the user says. Returns the Transfers njord then paired
     * itself, as that left them unambiguous.
     */
    @Transactional
    fun reject(match: Match): List<Transfer> {
        accounts.allLocked()
        Transfer.of(match, transfers.unpairedOf(match)) // or it is refused, being no match
        if (match in transfers.rejected()) throw CannotPair("You already said these two are not a transfer")
        transfers.reject(match)
        return pairUnambiguousAmong(transfers.unpairedLike(match))
    }

    /**
     * Unpairs the Transfer of this [match], which the user thereby rejects, and pairs what that leaves unambiguous.
     * That can only be among transactions of the same amount: no other gains or loses a candidate.
     */
    @Transactional
    fun unpair(match: Match) {
        accounts.allLocked()
        if (!transfers.unpair(match)) throw NotPaired()
        transfers.reject(match)
        pairUnambiguousAmong(transfers.unpairedLike(match))
    }

    private fun pairUnambiguousAmong(unpaired: List<AccountTransaction>): List<Transfer> =
        Transfer.unambiguousAmong(unpaired, transfers.rejected()).also { transfers.pair(it) }
}
