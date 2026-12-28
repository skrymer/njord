package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.domain.Transfer

/** Where the paired Transfers are kept. */
interface TransferRepository {
    /** Every Account's Imported transactions that are in no Transfer, in no order. */
    fun unpaired(): List<AccountTransaction>

    /** Stores [transfers], whose transactions are then paired. */
    fun pair(transfers: List<Transfer>)

    /** Removes the Transfer of this [match], leaving its two transactions unpaired. Returns whether there was one. */
    fun unpair(match: Match): Boolean

    /** Remembers that the user rejected [match], for as long as both its transactions are held. */
    fun reject(match: Match)

    /** Every match the user rejected. */
    fun rejected(): Set<Match>
}
