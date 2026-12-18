package io.github.skrymer.njord.accounts

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.AccountName
import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.service.AccountRepository
import java.util.concurrent.atomic.AtomicInteger

/**
 * Taken once, as the JVM starts: Gradle's test worker id and the start time in base 36. A second run
 * on the same database, or a parallel fork on it, never repeats a key.
 */
private val run = (System.getProperty("org.gradle.test.worker") ?: "ide") +
    System.currentTimeMillis().toString(36)

/** Numbers the keys within the run. */
private val next = AtomicInteger()

/** An Account name no other test's Account has, starting with [label]. */
fun nextAccountName(label: String = "Everyday") = "$label $run-${next.incrementAndGet()}"

/** Stores an Account through the port, at CommBank under a name of its own unless the test names them. */
fun AccountRepository.storeAccount(
    name: String = nextAccountName(),
    institution: Institution = Institution.COMMBANK,
): Account = create(AccountName.of(name), institution)
