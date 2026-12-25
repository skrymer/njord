package io.github.skrymer.njord.accounts.domain

import io.github.skrymer.njord.accounts.importedTransaction
import org.junit.jupiter.api.Test
import java.time.LocalDate
import kotlin.random.Random
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * What the balance rule holds for any file, on random ones: no two rows of an Account are identical.
 *
 * Judge a change of the rule by the files whose verdict changed, and the everyday event each stands for (a hold,
 * its refund, then dinner), never by how few they are.
 */
class ReconciliationPropertyTest {
    private val random = Random(12)

    @Test
    fun `a right file of whole days is never flagged, however it was sorted and whenever it is imported`() {
        // Given random Accounts, each exported in files of whole days that overlap or follow on from each other
        val accounts = List(ACCOUNTS) { history().let { rows -> exports(rows).map { rows.wholeDays(it) } } }

        // When each Account's files are imported, one after the other
        val flagged = accounts.flatMap { flagsOf(it) }

        // Then none is flagged
        assertEquals(emptyList(), flagged.take(SHOWN), "${flagged.size} right files were flagged")
    }

    @Test
    fun `a right file that starts or ends partway through a day is never flagged`() {
        // Given random Accounts, each exported in files that overlap or follow on from each other at any row
        val accounts = List(ACCOUNTS) { history().let { rows -> exports(rows).map { rows.slice(it) } } }

        // When each Account's files are imported, one after the other
        val flagged = accounts.flatMap { flagsOf(it) }

        // Then none is flagged
        assertEquals(emptyList(), flagged.take(SHOWN), "${flagged.size} right files were flagged")
    }

    @Test
    fun `the random files include a hold and its refund, and that day's dinner in the next file`() {
        // Given random Accounts, each exported in files that start and end at any row
        val accounts = List(ACCOUNTS) { history().let { rows -> rows to exports(rows) } }

        // When the files are looked through for one that ends on a refund, with a later row of that day in the next
        val dinners = accounts.sumOf { (rows, files) ->
            files.zipWithNext().count { (file, next) -> next.first == file.last + 1 && rows.dinnerAt(next.first) }
        }

        // Then there are many
        assertTrue(dinners > 100, "only $dinners such files")
    }

    /** Whether the row at [index] follows an amount and the same amount back, all on one day. */
    private fun List<ImportedTransaction>.dinnerAt(index: Int): Boolean {
        val day = subList((index - 2).coerceAtLeast(0), index + 1)
        return day.size == 3 && day.distinctBy { it.date }.size == 1 && day[0].amount + day[1].amount == Cents(0)
    }

    @Test
    fun `a flag on another Account's newer file names what every amount comes to, and what the file says`() {
        // Given random Accounts' first days, and the days of another Account after them, as the bank lists them
        val pairs = List(ACCOUNTS) {
            val held = history().run { wholeDays(0..random.nextInt(ROWS / 2)) }
            held to history().filter { row -> row.date > held.last().date }
        }.filter { (_, file) -> file.isNotEmpty() }

        // When the other Account's file is imported into the first
        val wrong = pairs.mapNotNull { (held, file) ->
            val everyAmount = held.last().balance.value + file.sumOf { it.amount.value }
            misnamed(held, file, should = everyAmount, says = file.last().balance.value)
        }

        // Then each flag names both
        assertEquals(emptyList(), wrong.take(SHOWN), "${wrong.size} flags named another amount")
    }

    @Test
    fun `a flag on another Account's older file names what it ends at, and what the next held day starts from`() {
        // Given random Accounts' last days, and the days of another Account before them, as the bank lists them
        val pairs = List(ACCOUNTS) {
            val held = history().run { wholeDays(random.nextInt(ROWS / 2, ROWS)..lastIndex) }
            held to history().filter { row -> row.date < held.first().date }
        }.filter { (_, file) -> file.isNotEmpty() }

        // When the other Account's file is imported into the first
        val wrong = pairs.mapNotNull { (held, file) ->
            val heldStart = held.first().let { it.balance - it.amount }
            misnamed(held, file, should = file.last().balance.value, says = heldStart.value)
        }

        // Then each flag names both
        assertEquals(emptyList(), wrong.take(SHOWN), "${wrong.size} flags named another amount")
    }

    /**
     * Imports a [file] into an Account that holds [held], both as the bank lists them, and tells of a flag that
     * names other balances than what it [should] be and what the file [says].
     */
    private fun misnamed(
        held: List<ImportedTransaction>,
        file: List<ImportedTransaction>,
        should: Long,
        says: Long,
    ): String? {
        val holding = Additions.of(EVERYDAY, Reading.Read(held.asReversed()), emptyList()).transactions.asReversed()
        val reason = Additions.of(EVERYDAY, Reading.Read(file.asReversed()), holding).reason ?: return null
        val named = DOLLARS.findAll(reason.replace("−\u2060", "-"))
            .map { it.destructured }
            .map { (sign, dollars) -> (sign + dollars.filter(Char::isDigit)).toLong() }
        return "$reason\n  held: $held\n  file: $file".takeIf { named.toList() != listOf(should, says) }
    }

    /** An Account's rows, oldest first: some days hold several, and an amount often comes straight back. */
    private fun history(): List<ImportedTransaction> {
        var date = LocalDate.of(2026, 1, 1)
        var balance = random.nextLong(1, 40) * 10_000
        var last = 0L
        return List(ROWS) { row ->
            if (random.nextInt(100) < 45) date = date.plusDays(random.nextLong(1, 3))
            val amount = if (last != 0L && random.nextInt(4) == 0) -last else random.nextLong(-60, 60) * 100 + 50
            last = amount
            balance += amount
            importedTransaction(date, amount, "Row $row", balance)
        }
    }

    /** Which of the [rows] each of an Account's files lists, in the order they are imported, with no gap between. */
    private fun exports(rows: List<ImportedTransaction>): List<IntRange> {
        var first = random.nextInt(rows.size)
        var last = random.nextInt(first, rows.size)
        return listOf(first..last) + List(FILES - 1) {
            val from = random.nextInt((last + 2).coerceAtMost(rows.size))
            val to = random.nextInt(maxOf(from, first - 1), rows.size)
            first = minOf(first, from)
            last = maxOf(last, to)
            from..to
        }
    }

    private fun List<ImportedTransaction>.wholeDays(range: IntRange) =
        filter { it.date in this[range.first].date..this[range.last].date }

    /** Imports an Account's [files], each sorted one way or another, and tells of every one that is flagged. */
    private fun flagsOf(files: List<List<ImportedTransaction>>): List<String> {
        var held = emptyList<FingerprintedTransaction>()
        return files.mapNotNull { rows ->
            val file = sorted(rows)
            val additions = Additions.of(EVERYDAY, Reading.Read(file), held)
            val flag = additions.reason?.let { "$it\n  held: ${held.map { row -> row.transaction }}\n  file: $file" }
            held = (held + additions.transactions.asReversed()).sortedBy { it.transaction.date }
            flag
        }
    }

    /** The [rows] as the bank lists them, newest first, or re-sorted oldest first, or by their dates alone. */
    private fun sorted(rows: List<ImportedTransaction>) = when (random.nextInt(3)) {
        0 -> rows.asReversed()
        1 -> rows
        else -> rows.asReversed().sortedBy { it.date }
    }

    private companion object {
        const val EVERYDAY = 1L
        const val ACCOUNTS = 10_000
        const val ROWS = 14
        const val FILES = 4
        const val SHOWN = 3

        /** A balance in a reason, with a hyphen for its minus sign once that is put in its place. */
        val DOLLARS = Regex("""(-?)\$([\d,]+\.\d\d)""")
    }
}
