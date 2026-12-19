package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.AccountNameMissing
import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.service.Accounts
import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

/** What the user gives to create an Account. */
data class NewAccount(val name: String, val institution: Institution)

@RestController
@RequestMapping("/api/accounts")
class AccountController(private val accounts: Accounts) {
    @GetMapping
    fun listAccounts(): List<Account> = accounts.list()

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    fun createAccount(@RequestBody account: NewAccount): Account = accounts.create(account.name, account.institution)

    @ExceptionHandler
    fun nameMissing(error: AccountNameMissing): ProblemDetail =
        ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, error.message.orEmpty())
}
