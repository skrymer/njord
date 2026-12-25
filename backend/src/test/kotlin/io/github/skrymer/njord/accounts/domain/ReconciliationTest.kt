package io.github.skrymer.njord.accounts.domain

import io.github.skrymer.njord.accounts.importedTransaction
import org.junit.jupiter.api.Test
import java.time.LocalDate
import kotlin.test.assertEquals

/**
 * Whether an Import's balances continue from what its Account held: the Opening balance plus every amount up to the
 * file's newest row is the balance reported there. An Import where it isn't is flagged, naming both.
 */
class ReconciliationTest {
    @Test
    fun `a file whose balance doesn't continue from the Account's is flagged, naming the expected and reported one`() {
        // Given an Account holding $100.00 at 3 December
        val held = imported(row(3, -2_000, balance = 10_000), row(1, 12_000, balance = 12_000))

        // When a file is imported whose one row, $5.00 in, leaves $800.00
        val additions = importing(held, row(5, 500, balance = 80_000))

        // Then it is flagged, for the $105.00 expected and the $800.00 reported
        assertEquals("FLAGGED", additions.status.name)
        assertEquals(
            "The balance at 5 Dec 2026 should be $105.00, but the file says $800.00. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `an older file moves the Opening balance back to its oldest row, and the Account reconciles`() {
        // Given an Account whose oldest row, $20.00 out on 10 December, left $100.00
        val held = imported(row(10, -2_000, balance = 10_000))

        // When the days before it are imported, up to the $120.00 it started from
        val additions = importing(held, row(5, -3_000, balance = 12_000), row(1, 15_000, balance = 15_000))

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
        assertEquals(ImportStatus.IMPORTED, additions.status)
    }

    @Test
    fun `an older file that ends partway through a held day isn't flagged for that day's later rows`() {
        // Given an Account holding the whole of 5 December: $30.00 out, then $20.00 out later that day
        val held = imported(row(5, -2_000, balance = 10_000, "Dinner"), row(5, -3_000, balance = 12_000, "Lunch"))

        // When an export made between the two, with the days before, is imported
        val additions = importing(
            held,
            row(5, -3_000, balance = 12_000, "Lunch"),
            row(1, 15_000, balance = 15_000, "Salary"),
        )

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `an older file that doesn't join up with the next held day is flagged, naming what that day started from`() {
        // Given an Account whose oldest row, $20.00 out on 10 December, left $100.00, so the day started from $120.00
        val held = imported(row(10, -2_000, balance = 10_000))

        // When an older file is imported that ends on 5 December at $150.00
        val additions = importing(held, row(5, -5_000, balance = 15_000), row(1, 20_000, balance = 20_000))

        // Then it is flagged, for the $150.00 expected and the $120.00 the held day started from
        assertEquals(ImportStatus.FLAGGED, additions.status)
        assertEquals(
            "The balance before 10 Dec 2026 should be $150.00, but the transactions already imported there start " +
                "from $120.00. The file may be another Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `an overdrawn balance is written with its minus sign before the dollars`() {
        // Given an Account holding $10.00
        val held = imported(row(1, 1_000, balance = 1_000))

        // When a file is imported whose row takes $10.05 out, but which reports $1,234.50 overdrawn
        val additions = importing(held, row(2, -1_005, balance = -123_450))

        // Then both balances read as overdrawn, the five cents one included
        assertEquals(
            "The balance at 2 Dec 2026 should be −$0.05, but the file says −$1,234.50. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `a file whose rows chain on from the Account's balance is imported with no reason`() {
        // Given an Account holding $100.00 at 3 December
        val held = imported(row(3, -2_000, balance = 10_000), row(1, 12_000, balance = 12_000))

        // When a file overlapping its last row is imported, its new row leaving $95.00
        val additions = importing(held, row(5, -500, balance = 9_500), row(3, -2_000, balance = 10_000))

        // Then it is imported, not flagged
        assertEquals(ImportStatus.IMPORTED, additions.status)
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a newer file with rows missing between the held ones and its own is flagged`() {
        // Given an Account holding $100.00 at 3 December
        val held = imported(row(3, -2_000, balance = 10_000))

        // When a file is imported that starts on 9 December, after $40.00 went out unseen
        val additions = importing(held, row(10, -500, balance = 5_000), row(9, -500, balance = 5_500))

        // Then it is flagged, for the $90.00 expected and the $50.00 reported, and both rows are added
        assertEquals(ImportStatus.FLAGGED, additions.status)
        assertEquals(
            "The balance at 10 Dec 2026 should be $90.00, but the file says $50.00. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
        assertEquals(2, additions.transactions.size)
    }

    @Test
    fun `a file listing a held day in another order, so with other balances, isn't flagged`() {
        // Given an Account holding a day that started from $100.00: lunch, then dinner
        val held = imported(row(5, -2_000, balance = 5_000, "Dinner"), row(5, -3_000, balance = 7_000, "Lunch"))

        // When a later file lists dinner before lunch, and a coffee after both
        val additions = importing(
            held,
            row(5, -500, balance = 4_500, "Coffee"),
            row(5, -3_000, balance = 5_000, "Lunch"),
            row(5, -2_000, balance = 8_000, "Dinner"),
        )

        // Then only the coffee is added, and the Import isn't flagged
        assertEquals(1, additions.transactions.size)
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a file with no rows reports no balance, so it isn't flagged`() {
        // Given an Account that holds nothing, and one that does
        val held = imported(row(3, -2_000, balance = 10_000))

        // When a file with no rows is imported into each
        val statuses = listOf(importing(emptyList()), importing(held)).map { it.status }

        // Then neither Import is flagged
        assertEquals(listOf(ImportStatus.IMPORTED, ImportStatus.IMPORTED), statuses)
    }

    @Test
    fun `a file that fills a gap isn't flagged, once every row between is in`() {
        // Given an Account with a gap: $100.00 at 3 December, and $55.00 at 9 December after $5.00 out
        val held = imported(row(3, -2_000, balance = 10_000)) + imported(row(9, -500, balance = 5_500))

        // When the $40.00 that went out between is imported
        val additions = importing(held, row(6, -4_000, balance = 6_000))

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    private companion object {
        const val EVERYDAY = 1L

        /** A row on a [day] of December 2026, which left the Account at [balance]. */
        fun row(day: Int, cents: Long, balance: Long, description: String = "Coffee Corner") =
            importedTransaction(LocalDate.of(2026, 12, day), cents, description, balance)

        /** Imports a file of [rows], newest first, into an Account holding [held], oldest first. */
        fun importing(held: List<FingerprintedTransaction>, vararg rows: ImportedTransaction): Additions =
            Additions.of(EVERYDAY, Reading.Read(rows.toList()), held)

        /** What an Account that held nothing holds once a file of [rows] is imported, oldest first. */
        fun imported(vararg rows: ImportedTransaction): List<FingerprintedTransaction> =
            importing(emptyList(), *rows).transactions.asReversed()
    }
}
