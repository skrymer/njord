package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Transfer

/** Where the paired Transfers are kept. */
interface TransferRepository {
    /** Every Account's Imported transactions that are in no Transfer, in no order. */
    fun unpaired(): List<AccountTransaction>

    /** Stores [transfers], whose transactions are then paired. */
    fun pair(transfers: List<Transfer>)
}
