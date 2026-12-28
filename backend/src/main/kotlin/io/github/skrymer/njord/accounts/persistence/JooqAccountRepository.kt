package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.AccountName
import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.jooq.tables.records.AccountRecord
import io.github.skrymer.njord.jooq.tables.references.ACCOUNT
import org.jooq.DSLContext
import org.springframework.stereotype.Repository

@Repository
class JooqAccountRepository(private val dsl: DSLContext) : AccountRepository {
    override fun create(name: AccountName, institution: Institution): Account =
        dsl.insertInto(ACCOUNT)
            .set(ACCOUNT.NAME, name.value)
            .set(ACCOUNT.INSTITUTION, institution.name)
            .returning()
            .fetchSingle()
            .toAccount()

    override fun all(): List<Account> = dsl.selectFrom(ACCOUNT).orderBy(ACCOUNT.ID).fetch { it.toAccount() }

    // in one order for every caller, so two never each hold an Account the other waits for
    override fun allLocked(): List<Account> =
        dsl.selectFrom(ACCOUNT).orderBy(ACCOUNT.ID).forNoKeyUpdate().fetch { it.toAccount() }
}

/** A stored row's Account; its id is nullable in the record only because the database generates it. */
internal fun AccountRecord.toAccount() =
    Account(checkNotNull(id) { "A stored account has an id" }, name, Institution.valueOf(institution))
