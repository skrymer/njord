package io.github.skrymer.njord.accounts.domain

import java.math.BigDecimal
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * An Account's Imported transactions, checked against the balances its Institution reported. They come in any order
 * of their days, but oldest first within one.
 */
class Reconciliation(transactions: List<ImportedTransaction>) {
    /** Oldest first: sorting by day keeps each day's order. */
    private val transactions = transactions.sortedBy { it.date }

    /**
     * Where the balances don't continue once a [file], newest row first, is among the Account's transactions, as
     * the user reads it: at the file's newest row, or from its days into the next one the Account holds. Null when
     * they do, or when the file has no rows and so reports no balance.
     */
    fun mismatch(file: List<ImportedTransaction>): String? {
        val newest = file.firstOrNull() ?: return null
        return mismatchAt(newest, file) ?: mismatchAfter(newest.date)
    }

    private fun mismatchAt(newest: ImportedTransaction, file: List<ImportedTransaction>): String? {
        // Of its newest day the file's own rows: any other the Account holds came after the file was made.
        val upToNewest = transactions.filter { it.date < newest.date } + file.filter { it.date == newest.date }
        return compare(balanceAfter(upToNewest), newest.balance) { expected, reported ->
            "The balance at ${newest.date.format(DAY)} should be $expected, but the file says $reported."
        }
    }

    private fun mismatchAfter(day: LocalDate): String? {
        val next = transactions.firstOrNull { it.date > day } ?: return null
        val upToDay = transactions.filter { it.date <= day }
        return compare(balanceAfter(upToDay), balanceBefore(next)) { expected, reported ->
            "The balance before ${next.date.format(DAY)} should be $expected, " +
                "but the transactions already imported there start from $reported."
        }
    }

    /** What [say] makes of two balances in dollars, with the likely causes, or null when they are equal. */
    private fun compare(expected: Cents, reported: Cents, say: (String, String) -> String): String? =
        if (expected == reported) null else "${say(dollars(expected), dollars(reported))} $CAUSES"

    /** What the Account's Opening balance and the amounts of [moved] come to. */
    private fun balanceAfter(moved: List<ImportedTransaction>) =
        Cents(balanceBefore(transactions.first()).value + moved.sumOf { it.amount.value })

    /** What the Institution reported the Account held just before [transaction]. */
    private fun balanceBefore(transaction: ImportedTransaction) =
        Cents(transaction.balance.value - transaction.amount.value)

    private companion object {
        const val CAUSES = "The file may be another Account's, or transactions may be missing."
        val DAY: DateTimeFormatter = DateTimeFormatter.ofPattern("d MMM uuuu", Locale.ENGLISH)

        /** [cents] in dollars, `−$1,234.50`, with the minus sign the app's screens use. */
        fun dollars(cents: Cents): String {
            val amount = BigDecimal.valueOf(cents.value, 2)
            return (if (amount.signum() < 0) "−" else "") + "$%,.2f".format(Locale.ENGLISH, amount.abs())
        }
    }
}
