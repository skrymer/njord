package io.github.skrymer.njord.accounts.domain

import java.math.BigDecimal
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * The Imported transactions an Account [held] and the ones a [file], newest row first, lists, checked against the
 * balances the Institution reported. The held ones come in any order of their days, but oldest first within one.
 */
class Reconciliation(private val held: List<FingerprintedTransaction>, file: List<FingerprintedTransaction>) {
    private val file = file.map { it.transaction }.asReversed()
    private val listed = file.map { it.fingerprint }.toSet()

    /** Every one once, oldest first: sorting by day keeps each day's order. */
    private val transactions = (held + file.asReversed()).distinctBy { it.fingerprint }
        .map { it.transaction }
        .sortedBy { it.date }

    /**
     * Where the balances don't continue, as the user reads it: at the end of the file's newest day, or from there
     * into the next day the Account held. Null when they do, or when the file has no rows and so reports no balance.
     */
    fun mismatch(): String? {
        val newest = file.maxOfOrNull { it.date } ?: return null
        return mismatchAt(newest) ?: mismatchAfter(newest)
    }

    private fun mismatchAt(date: LocalDate): String? {
        val fileDay = Day(file.on(date))
        val expected = balanceAfter(transactions.filter { it.date < date }) + fileDay.moved
        val unlisted = held.filter { it.fingerprint !in listed }.map { it.transaction }.on(date)
        if (unlisted.isEmpty()) return mismatchAt(date, expected, fileDay.end)

        // The file starts after the held rows of its newest day it doesn't list, or was made before them.
        val heldDay = Day(held.map { it.transaction }.on(date))
        val missed = Day(unlisted).moved
        return if (heldDay.start + missed == fileDay.start) {
            mismatchAt(date, expected + missed, fileDay.end)
        } else {
            mismatchAt(date, expected, fileDay.end) ?: mismatchAt(date, heldDay.end - missed, fileDay.end)
        }
    }

    private fun mismatchAt(date: LocalDate, expected: Cents, reported: Cents) =
        compare(expected, reported) { should, says ->
            "The balance at ${date.format(DATE)} should be $should, but the file says $says."
        }

    private fun mismatchAfter(date: LocalDate): String? {
        val next = transactions.firstOrNull { it.date > date }?.date ?: return null
        val expected = balanceAfter(transactions.filter { it.date <= date })
        return compare(expected, Day(transactions.on(next)).start) { should, starts ->
            "The balance before ${next.format(DATE)} should be $should, " +
                "but the transactions already imported there start from $starts."
        }
    }

    /** What [say] makes of two balances in dollars, with the likely causes, or null when they are equal. */
    private fun compare(expected: Cents, reported: Cents, say: (String, String) -> String): String? =
        if (expected == reported) null else "${say(dollars(expected), dollars(reported))} $CAUSES"

    /** What the Account's Opening balance and the amounts of its [oldest] transactions come to. */
    private fun balanceAfter(oldest: List<ImportedTransaction>) =
        oldest.fold(Day(transactions.on(transactions.first().date)).start) { balance, row -> balance + row.amount }

    private fun List<ImportedTransaction>.on(date: LocalDate) = filter { it.date == date }

    private companion object {
        const val CAUSES = "The file may be another Account's, or transactions may be missing."
        val DATE: DateTimeFormatter = DateTimeFormatter.ofPattern("d MMM uuuu", Locale.ENGLISH)

        /**
         * [cents] in dollars, `−$1,234.50`, with the minus sign the app's screens use. A word joiner after it keeps
         * a line from ending there, where the balance would read as positive.
         */
        fun dollars(cents: Cents): String {
            val amount = BigDecimal.valueOf(cents.value, 2)
            return (if (amount.signum() < 0) "−\u2060" else "") + "$%,.2f".format(Locale.ENGLISH, amount.abs())
        }
    }
}

/**
 * One day's [rows], oldest first, at least one. Its balances tell where it starts and ends whatever order the rows
 * came in: a row's balance is what the next one starts from. Where they don't tell, as when the Institution listed
 * the day in another order in between, the first and last row do.
 */
private class Day(rows: List<ImportedTransaction>) {
    private val before = rows.map { it.balance - it.amount }
    private val after = rows.map { it.balance }

    /** What the Account held before the day. */
    val start: Cents = onlyOneIn(before, after) ?: before.first()

    /** What the Account held after the day. */
    val end: Cents = onlyOneIn(after, before) ?: after.last()

    /** What the day's amounts come to. */
    val moved: Cents = rows.map { it.amount }.reduce(Cents::plus)

    /** The one balance left of [balances] once each of [others] is taken out once, or null when it isn't just one. */
    private fun onlyOneIn(balances: List<Cents>, others: List<Cents>): Cents? {
        val left = balances.toMutableList()
        others.forEach { left.remove(it) }
        return left.distinct().singleOrNull()
    }
}
