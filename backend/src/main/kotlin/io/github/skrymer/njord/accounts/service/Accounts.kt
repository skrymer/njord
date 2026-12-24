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
     * The Account, held until the caller's transaction ends: another caller asking for it waits until then, so two
     * Imports into one Account run one after the other, the second seeing what the first added.
     */
    fun findLocked(id: Long): Account?
}

/** Creates and lists the user's Accounts. */
@Service
class Accounts(private val repository: AccountRepository) {
    fun create(name: String, institution: Institution): Account = repository.create(AccountName.of(name), institution)

    fun list(): List<Account> = repository.all()
}
