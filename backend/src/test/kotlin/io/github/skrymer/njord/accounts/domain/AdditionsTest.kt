package io.github.skrymer.njord.accounts.domain

import io.github.skrymer.njord.accounts.importedTransaction
import org.junit.jupiter.api.Test
import java.time.LocalDate
import kotlin.test.assertEquals

/** Which of a file's rows an Import adds to an Account: those whose Fingerprint the Account doesn't hold yet. */
class AdditionsTest {
    @Test
    fun `two identical rows in one file are both added, told apart by their occurrence`() {
        // Given a file with two identical coffees and a third for another amount
        val reading = Reading.Read(listOf(coffee(-450), coffee(-450), coffee(-500)))

        // When it is imported into an Account that holds nothing
        val additions = Additions.of(EVERYDAY, reading, held = emptySet())

        // Then every row is added in the file's order, the upper and so later coffee as the second occurrence
        assertEquals(listOf(2, 1, 1), additions.transactions.map { it.fingerprint.occurrence })
        assertEquals(reading.transactions, additions.transactions.map { it.transaction })
        assertEquals(0, additions.skipped)
    }

    @Test
    fun `a row whose Fingerprint the Account holds is skipped, and only a further identical one is added`() {
        // Given an Account that holds one coffee, and a file with two of it, in another order of the day's rows
        val held = Additions.of(EVERYDAY, Reading.Read(listOf(coffee(-450, balance = 9_550))), held = emptySet())
        val reading = Reading.Read(listOf(coffee(-450, balance = 8_000), coffee(-450, balance = 8_450)))

        // When the file is imported into it
        val additions = Additions.of(EVERYDAY, reading, held.transactions.map { it.fingerprint }.toSet())

        // Then the lower one is skipped, whatever its balance, and the upper one is added
        assertEquals(listOf(coffee(-450, balance = 8_000)), additions.transactions.map { it.transaction })
        assertEquals(1, additions.skipped)
    }

    @Test
    fun `a later purchase identical to a held one is the one added, as a file lists its newest row first`() {
        // Given an Account that holds a coffee, and a newer file with a later identical one above it
        val held = Additions.of(EVERYDAY, Reading.Read(listOf(coffee(-450, balance = 9_550))), held = emptySet())
        val reading = Reading.Read(listOf(coffee(-450, balance = 7_100), coffee(-450, balance = 9_550)))

        // When the file is imported into it
        val additions = Additions.of(EVERYDAY, reading, held.transactions.map { it.fingerprint }.toSet())

        // Then the later coffee is added, with its own balance
        assertEquals(listOf(coffee(-450, balance = 7_100)), additions.transactions.map { it.transaction })
    }

    private companion object {
        const val EVERYDAY = 1L

        fun coffee(cents: Long, balance: Long = 0) =
            importedTransaction(LocalDate.of(2026, 12, 1), cents, balance = balance)
    }
}
