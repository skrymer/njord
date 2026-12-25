package io.github.skrymer.njord.accounts.domain

import java.math.BigDecimal
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * The Imported transactions an Account [held] and the ones a [file] lists, checked against the balances the
 * Institution reported. A day's rows come in the order of the files they were in, taken as newest first, which holds
 * unless the user re-sorted one: only where the day's balances don't tell its order does that one decide.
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
        val mismatches = openings().map { mismatchAt(newest, it) ?: mismatchAfter(newest, it) }
        return if (null in mismatches) null else mismatches.first()
    }

    /**
     * Every balance the Account may have opened with, first the one that leads into its second day, or that one alone
     * when the second day's balances tell where it starts.
     */
    private fun openings(): List<Cents> {
        val oldest = transactions.first().date
        val next = transactions.firstOrNull { it.date > oldest }?.let { Day(transactions.on(it.date)) }
        val starts = Day(transactions.on(oldest), next?.start).starts
        return starts.filter { it == next?.toldStart }.ifEmpty { starts }
    }

    private fun mismatchAt(date: LocalDate, opening: Cents): String? {
        val before = balanceAfter(opening, transactions.filter { it.date < date })
        val fileDay = Day(file.on(date), before)
        val expected = before + fileDay.moved
        val unlisted = held.filter { it.fingerprint !in listed }.map { it.transaction }.on(date)
        if (unlisted.isEmpty()) return mismatchAt(date, expected, fileDay.end)

        // The file starts after one or more of the held rows of that day it doesn't list, or was made before them.
        val heldDay = Day(held.map { it.transaction }.on(date), before)
        val amounts = unlisted.map { it.amount }
        val moves = amounts.runningReduce(Cents::plus)
        // An older file's rows come in after the later ones, so the missed rows may be the last to come in.
        val missed = (moves + amounts.asReversed().runningReduce(Cents::plus))
            .find { heldDay.start + it in fileDay.starts }
        val listedMoved = heldDay.moved - moves.last()
        val misfit = mismatchAt(date, expected, fileDay.end)
            ?: mismatchAt(date, heldDay.start + listedMoved, fileDay.end)
                .takeIf { heldDay.starts.none { start -> start + listedMoved == fileDay.end } }
        val everyAmount = balanceAfter(opening, transactions.filter { it.date <= date })
        return when {
            misfit == null -> null
            missed != null -> mismatchAt(date, expected + missed, fileDay.endFrom(heldDay.start + missed))
            // Every amount can come to what a file says that doesn't fit the held rows.
            else -> mismatchAt(date, everyAmount, fileDay.end) ?: misfit
        }
    }

    private fun mismatchAt(date: LocalDate, expected: Cents, reported: Cents) =
        compare(expected, reported) { should, says ->
            "The balance at ${date.format(DATE)} should be $should, but the file says $says."
        }

    private fun mismatchAfter(date: LocalDate, opening: Cents): String? {
        val next = transactions.firstOrNull { it.date > date }?.date ?: return null
        val expected = balanceAfter(opening, transactions.filter { it.date <= date })
        return compare(expected, Day(transactions.on(next), expected).start) { should, starts ->
            "The balance before ${next.format(DATE)} should be $should, " +
                "but the transactions already imported there start from $starts."
        }
    }

    /** What [say] makes of two balances in dollars, with the likely causes, or null when they are equal. */
    private fun compare(expected: Cents, reported: Cents, say: (String, String) -> String): String? =
        if (expected == reported) null else "${say(dollars(expected), dollars(reported))} $CAUSES"

    /** What the Account's [opening] balance and the amounts of its [oldest] transactions come to. */
    private fun balanceAfter(opening: Cents, oldest: List<ImportedTransaction>) =
        oldest.fold(opening) { balance, row -> balance + row.amount }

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
 * the day in another order in between, the first and last row do. A day whose amounts cancel out may start from any
 * of its balances, so it starts from the [expected] one when that is among them.
 */
private class Day(rows: List<ImportedTransaction>, private val expected: Cents? = null) {
    private val before = rows.map { it.balance - it.amount }
    private val after = rows.map { it.balance }

    /** The day's [start] when its balances or the [expected] one tell it, or null when only its rows' order does. */
    val toldStart: Cents? = onlyOneIn(before, after)

    /** What the Account held before the day. */
    val start: Cents = toldStart ?: before.first()

    /** Every balance the day may start from, [start] first: any of its balances when its amounts cancel out. */
    val starts: List<Cents> =
        listOf(start) + if (before.sortedBy { it.value } == after.sortedBy { it.value }) before else emptyList()

    /** What the Account held after the day. */
    val end: Cents = onlyOneIn(after, before) ?: after.last()

    /** What the Account held after the day, had it started from [start], one of its [starts]. */
    fun endFrom(start: Cents): Cents = if (start == this.start) end else start

    /** What the day's amounts come to. */
    val moved: Cents = rows.map { it.amount }.reduce(Cents::plus)

    /**
     * The one balance left of [balances] once each of [others] is taken out once. When none is left, the [expected]
     * one if they hold it. Null when they don't tell.
     */
    private fun onlyOneIn(balances: List<Cents>, others: List<Cents>): Cents? {
        val left = balances.toMutableList()
        others.forEach { left.remove(it) }
        return if (left.isEmpty()) expected?.takeIf { it in balances } else left.distinct().singleOrNull()
    }
}
