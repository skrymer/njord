package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.domain.AccountName
import org.springframework.stereotype.Service

/** Where Accounts are kept. */
interface AccountRepository {
    fun create(name: AccountName, institution: Institution): Account

    fun all(): List<Account>

    fun find(id: Long): Account?
}

/** Creates and lists the user's Accounts. */
@Service
class Accounts(private val repository: AccountRepository) {
    fun create(name: String, institution: Institution): Account = repository.create(AccountName.of(name), institution)

    fun list(): List<Account> = repository.all()
}
