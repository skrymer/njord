package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.domain.AccountName
import org.springframework.stereotype.Service

/** Where Accounts are kept. */
interface AccountRepository {
    fun create(name: AccountName, institution: Institution): Account

    fun all(): List<Account>

    /**
     * Every Account, held until the caller's transaction ends: another caller asking for them waits until then, so
     * Imports run one after the other, each seeing what the last one added. All of them, not just the Import's own,
     * since its Transfers may pair with any other's transactions.
     */
    fun allLocked(): List<Account>
}

/** Creates and lists the user's Accounts. */
@Service
class Accounts(private val repository: AccountRepository) {
    fun create(name: String, institution: Institution): Account = repository.create(AccountName.of(name), institution)

    fun list(): List<Account> = repository.all()
}
