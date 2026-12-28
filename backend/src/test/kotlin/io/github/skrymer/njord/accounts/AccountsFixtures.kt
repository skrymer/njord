package io.github.skrymer.njord.accounts

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.AccountName
import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.Additions
import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.Import
import io.github.skrymer.njord.accounts.domain.ImportFile
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.domain.Reading
import io.github.skrymer.njord.accounts.domain.Refusal
import io.github.skrymer.njord.accounts.domain.Transfer
import io.github.skrymer.njord.accounts.domain.TransferSide
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.service.TransferRepository
import java.time.Instant
import java.time.LocalDate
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

/** When the run started, in milliseconds, short enough to leave an amount room for its number within the run. */
private val runStart = System.currentTimeMillis() % 10_000_000_000

/**
 * A size in cents no other test's transactions have. Transfers pair across every Account in the database, so a test
 * of pairing needs amounts no other row can match.
 */
fun nextCents(): Long = runStart * 1_000 + next.incrementAndGet()

/** Stores an Import of [transactions] into [account] through the port, as a file read whole. */
fun ImportRepository.storeImport(account: Account, vararg transactions: ImportedTransaction): Import =
    storeReading(account, Reading.Read(transactions.toList()))

/** Stores a Refused import into [account] through the port. */
fun ImportRepository.storeRefusedImport(account: Account): Import =
    storeReading(account, Reading.Refused(Refusal(row = 2, field = "Amount", reason = "Row 2: Amount isn't a number")))

private fun ImportRepository.storeReading(account: Account, reading: Reading): Import =
    record(
        account,
        ImportFile("made-up.csv", byteArrayOf()),
        Instant.parse("2026-12-10T09:30:00Z"),
        Additions.of(account.id, reading, held = held(account.id)),
    )

/** An Imported transaction as an Institution reports it, with a balance no test reads unless it names one. */
fun importedTransaction(date: LocalDate, cents: Long, description: String = "Coffee Corner", balance: Long = 0) =
    ImportedTransaction(date, description, Cents(cents), Cents(balance))

/** An Account no database holds, for a rule tested without one. */
fun account(name: String = nextAccountName()) = Account(next.incrementAndGet().toLong(), name, Institution.COMMBANK)

/**
 * An Imported transaction on [account] under an id of its own, for a rule tested without a database; paired with one
 * of the same amount on [transferWith] when a test names that.
 */
fun accountTransaction(
    account: Account,
    date: LocalDate,
    cents: Long,
    description: String = "Coffee Corner",
    transferWith: Account? = null,
) = AccountTransaction(
    next.incrementAndGet().toLong(),
    account,
    importedTransaction(date, cents, description),
    transferWith?.let { TransferSide(next.incrementAndGet().toLong(), it, importedTransaction(date, -cents)) },
)

/** Pairs the unambiguous Transfers among the transactions [accounts] hold, and leaves every other test's alone. */
fun TransferRepository.pairBetween(vararg accounts: Account) =
    pair(Transfer.unambiguousAmong(unpaired().filter { it.account in accounts }, rejected()))

/** ADR 0001's volume: how many Imported transactions a year brings. */
const val ROWS_A_YEAR = 5_000

/** A date for each of a [year]'s [ROWS_A_YEAR] rows, oldest first and spread over it. */
fun datesOver(year: Int): List<LocalDate> {
    val first = LocalDate.of(year, 1, 1)
    return (0 until ROWS_A_YEAR).map { first.plusDays((it.toLong() * first.lengthOfYear()) / ROWS_A_YEAR) }
}

/**
 * The size in cents of the Transfer one of a year's [datesOver] rows is a side of: every tenth row is, each of its own
 * size within the year. Null for the other rows.
 */
fun transferCents(row: Int): Long? = if (row % 10 == 5) 100_000L + row else null

/** Stores an Account through the port, at CommBank under a name of its own unless the test names them. */
fun AccountRepository.storeAccount(
    name: String = nextAccountName(),
    institution: Institution = Institution.COMMBANK,
): Account = create(AccountName.of(name), institution)
