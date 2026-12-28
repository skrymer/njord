package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.AccountTransaction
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

    private fun pairUnambiguousAmong(unpaired: List<AccountTransaction>) =
        transfers.pair(Transfer.unambiguousAmong(unpaired, transfers.rejected()))
}
