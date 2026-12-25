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
            "The balance at 2 Dec 2026 should be −\u2060$0.05, but the file says −\u2060$1,234.50. The file may be " +
                "another Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `an overdrawn balance joins its minus sign to its dollars, so that no line breaks between them`() {
        // Given an Account holding $10.00
        val held = imported(row(1, 1_000, balance = 1_000))

        // When a file is imported that reports $1,234.50 overdrawn
        val additions = importing(held, row(2, -500, balance = -123_450))

        // Then a word joiner, which shows nothing, stands between the minus and the dollars
        assertEquals("−\u2060$1,234.50", additions.reason?.substringAfter("the file says ")?.substringBefore(". "))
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
    fun `another Account's file ending on the only day held is flagged, counting that day's held rows too`() {
        // Given an Account holding only 10 December, which went from $150.00 to $100.00
        val held = imported(row(10, -2_000, balance = 10_000, "Dinner"), row(10, -3_000, balance = 12_000, "Lunch"))

        // When another Account's days up to that one are imported, ending at $800.00
        val additions = importing(
            held,
            row(10, -10_000, balance = 80_000, "Rent"),
            row(2, 90_000, balance = 90_000, "Salary"),
        )

        // Then it is flagged, for the $750.00 that every amount of both comes to and the $800.00 reported
        assertEquals(
            "The balance at 10 Dec 2026 should be $750.00, but the file says $800.00. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `another Account's file ending on the only day held is flagged though that day's amounts cancel out`() {
        // Given an Account holding only 10 December, which started from $500.00 and came back to it
        val held = imported(
            row(10, -40_000, balance = 50_000, "Rent"),
            row(10, 40_000, balance = 90_000, "Transfer from savings"),
        )

        // When another Account's days up to that one are imported, ending at $2,555.00
        val additions = importing(
            held,
            row(10, -4_500, balance = 255_500, "Swim class"),
            row(1, 180_000, balance = 260_000, "Salary"),
        )

        // Then it is flagged, for the $500.00 the held rows started from
        assertEquals(
            "The balance at 10 Dec 2026 should be $500.00, but the file says $2,555.00. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `a gap is flagged though the missing amount came and went on the Account's oldest day`() {
        // Given an Account that got $200.00 and paid it back on 1 December, and paid for lunch on the 8th
        val held = imported(
            row(8, -5_000, balance = 45_000, "Lunch"),
            row(1, -20_000, balance = 50_000, "Card repayment"),
            row(1, 20_000, balance = 70_000, "Transfer from savings"),
        )

        // When a file of the 8th is imported that leaves out that day's $200.00 transfer
        val additions = importing(held, row(8, -4_300, balance = 60_700, "Fuel"))

        // Then it is flagged, for the $407.00 the Account's amounts come to
        assertEquals(
            "The balance at 8 Dec 2026 should be $407.00, but the file says $607.00. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `an older file isn't flagged when the held row after its last one takes that one back`() {
        // Given an Account whose oldest row is a $50.00 refund on 10 December, which left $2,556.00
        val held = imported(
            row(12, -6_400, balance = 249_200, "Dinner"),
            row(10, 5_000, balance = 255_600, "Hotel hold refund"),
        )

        // When the days up to the $50.00 hold before it are imported
        val additions = importing(
            held,
            row(10, -5_000, balance = 250_600, "Hotel hold"),
            row(1, 180_000, balance = 255_600, "Salary"),
        )

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a gap is flagged when the Account's second day tells which balance its oldest day ended on`() {
        // Given an Account that got $200.00 and paid it back on 1 December, then paid for lunch from the $500.00 left
        val held = imported(
            row(8, -5_000, balance = 45_000, "Lunch"),
            row(1, -20_000, balance = 50_000, "Card repayment"),
            row(1, 20_000, balance = 70_000, "Transfer from savings"),
        )

        // When the days from the 10th are imported, without the $200.00 transfer of the 9th
        val additions = importing(
            held,
            row(12, -6_000, balance = 54_700, "Dinner"),
            row(10, -4_300, balance = 60_700, "Fuel"),
        )

        // Then it is flagged, for the $347.00 the Account's amounts come to
        assertEquals(
            "The balance at 12 Dec 2026 should be $347.00, but the file says $547.00. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `an older file isn't flagged when it ends on a re-sorted held day whose amounts cancel out`() {
        // Given an Account whose file was sorted oldest first: a $250.00 hold and its refund, back at $1,374.50
        val held = imported(
            row(10, -25_000, balance = 112_450, "Hotel hold"),
            row(10, 25_000, balance = 137_450, "Hotel hold refund"),
            row(12, -6_400, balance = 131_050, "Dinner"),
        )

        // When the days up to the coffee just before the hold are imported
        val additions = importing(
            held,
            row(10, -550, balance = 137_450, "Coffee"),
            row(1, 100_000, balance = 138_000, "Salary"),
        )

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a file that starts partway through the last held day isn't flagged for that day's earlier rows`() {
        // Given an Account whose 5 December started from $100.00: $30.00 out, then $20.00 out
        val held = imported(row(5, -2_000, balance = 5_000, "Dinner"), row(5, -3_000, balance = 7_000, "Lunch"))

        // When a file is imported that starts at that day's dinner, with a coffee after it
        val additions = importing(
            held,
            row(5, -500, balance = 4_500, "Coffee"),
            row(5, -2_000, balance = 5_000, "Dinner"),
        )

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a file adding the earlier rows of the Account's oldest day moves the Opening balance back to them`() {
        // Given an Account whose oldest day came in from its dinner on, the $30.00 lunch before it missing
        val held = imported(row(6, -500, balance = 9_500), row(5, -2_000, balance = 10_000, "Dinner"))

        // When a file with the whole of that day is imported
        val additions = importing(
            held,
            row(6, -500, balance = 9_500),
            row(5, -2_000, balance = 10_000, "Dinner"),
            row(5, -3_000, balance = 12_000, "Lunch"),
        )

        // Then the lunch is added, and the Import isn't flagged
        assertEquals(1, additions.transactions.size)
        assertEquals(null, additions.reason)
    }

    @Test
    fun `an older file joins up with what the next held day started from, though its first row came in last`() {
        // Given an Account whose oldest day started from $150.00, its dinner imported before its lunch
        val held = imported(row(5, -2_000, balance = 10_000, "Dinner")) +
            imported(row(5, -3_000, balance = 12_000, "Lunch"))

        // When the days before are imported, ending at that $150.00
        val additions = importing(held, row(4, -5_000, balance = 15_000), row(1, 20_000, balance = 20_000))

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a file re-sorted oldest first isn't flagged for its order`() {
        // Given an Account that holds nothing
        val held = emptyList<FingerprintedTransaction>()

        // When a file is imported whose rows, two on each of two days, were sorted oldest first
        val additions = importing(
            held,
            row(1, 10_000, balance = 10_000, "Salary"),
            row(1, -500, balance = 9_500, "Coffee"),
            row(2, -1_000, balance = 8_500, "Lunch"),
            row(2, -2_000, balance = 6_500, "Dinner"),
        )

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a re-sorted file isn't flagged for a newest day whose amounts cancel out`() {
        // Given an Account that holds nothing
        val held = emptyList<FingerprintedTransaction>()

        // When a file sorted oldest first is imported, $50.00 going in and out again on its newest day
        val additions = importing(
            held,
            row(1, 10_000, balance = 10_000, "Salary"),
            row(2, 5_000, balance = 15_000, "Transfer in"),
            row(2, -5_000, balance = 10_000, "Bill"),
        )

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `an Account whose oldest day's amounts cancel out isn't flagged for not telling where it opened`() {
        // Given an Account holding only a $30.00 refund, which brought it from $70.00 to $100.00
        val held = imported(row(5, 3_000, balance = 10_000, "Refund"))

        // When a file adds the $30.00 lunch before it, which had brought the Account down from $100.00, and a coffee
        val additions = importing(
            held,
            row(6, -500, balance = 9_500, "Coffee"),
            row(5, 3_000, balance = 10_000, "Refund"),
            row(5, -3_000, balance = 7_000, "Lunch"),
        )

        // Then both are added, and the Import isn't flagged
        assertEquals(2, additions.transactions.size)
        assertEquals(null, additions.reason)
    }

    @Test
    fun `an older file joins up with a held day whose amounts cancel out, whichever way that day was sorted`() {
        // Given an Account holding a day sorted oldest first, $50.00 going in and out again from $100.00
        val held = imported(row(10, 5_000, balance = 15_000, "Transfer in"), row(10, -5_000, balance = 10_000, "Bill"))

        // When the days before are imported, ending at that $100.00
        val additions = importing(held, row(5, -2_000, balance = 10_000), row(1, 12_000, balance = 12_000))

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `importing a file again isn't flagged for a row a later file listed earlier in its day`() {
        // Given an Account holding a day's $30.00 lunch, and the $20.00 dinner a later file listed before it
        val lunch = row(5, -3_000, balance = 7_000, "Lunch")
        val held = imported(lunch).let { first ->
            val later = importing(
                first,
                row(5, -3_000, balance = 5_000, "Lunch"),
                row(5, -2_000, balance = 8_000, "Dinner"),
            )
            first + later.transactions
        }

        // When the first file is imported again
        val additions = importing(held, lunch)

        // Then it adds nothing, and isn't flagged
        assertEquals(0, additions.transactions.size)
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a file of a held day's middle row isn't flagged when that day's last row was imported first`() {
        // Given an Account that held a day's last row, dinner, before a file of the whole day added the two before it
        val dinner = row(8, -8_550, balance = 33_450, "Dinner")
        val fuel = row(8, -6_000, balance = 42_000, "Fuel")
        val held = imported(dinner).let { first ->
            first + importing(first, dinner, fuel, row(8, -2_000, balance = 48_000, "Coffee")).transactions.asReversed()
        }

        // When a file of only the middle row is imported
        val additions = importing(held, fuel)

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a file of a held day's middle row isn't flagged when held rows on both sides of it came in out of order`() {
        // Given an Account that held a day's dinner before a file of the whole day added the three rows before it
        val dinner = row(8, -8_550, balance = 32_000, "Dinner")
        val fuel = row(8, -6_000, balance = 42_000, "Fuel")
        val held = imported(dinner).let { first ->
            val wholeDay = importing(
                first,
                dinner,
                row(8, -1_450, balance = 40_550, "Lunch"),
                fuel,
                row(8, -2_000, balance = 48_000, "Coffee"),
            )
            first + wholeDay.transactions.asReversed()
        }

        // When a file of only the fuel, between the coffee and the lunch, is imported
        val additions = importing(held, fuel)

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a gap inside a held day is flagged when the missing row takes back that day's first one`() {
        // Given an Account whose 8 December started from $500.00: a $60.00 fuel hold, then dinner, ending at $354.50
        val held = imported(
            row(8, -8_550, balance = 35_450, "Dinner"),
            row(8, -6_000, balance = 44_000, "Fuel hold"),
        )

        // When a file of the taxi after them is imported, without the $60.00 refund in between
        val additions = importing(held, row(8, -2_340, balance = 39_110, "Taxi"))

        // Then it is flagged, for the $331.10 the Account's amounts come to
        assertEquals(
            "The balance at 8 Dec 2026 should be $331.10, but the file says $391.10. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `a file of the rest of a day isn't flagged when that day's held rows cancel out`() {
        // Given an Account whose 8 December so far has a $250.00 hotel hold and its refund, back at $937.70
        val held = imported(
            row(8, 25_000, balance = 93_770, "Hotel hold refund"),
            row(8, -25_000, balance = 68_770, "Hotel hold"),
            row(2, -6_230, balance = 93_770, "Fuel"),
        )

        // When a file of only that evening's dinner is imported
        val additions = importing(held, row(8, -5_500, balance = 88_270, "Dinner"))

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a re-sorted file whose new rows cancel out isn't flagged for following a held row of its day`() {
        // Given an Account whose 8 December so far has a lunch, leaving it overdrawn at -$116.80
        val held = imported(
            row(8, -1_450, balance = -11_680, "Lunch"),
            row(2, -6_230, balance = -10_230, "Fuel"),
        )

        // When a file of the hotel hold after it and its refund is imported, sorted oldest first
        val additions = importing(
            held,
            row(8, -25_000, balance = -36_680, "Hotel hold"),
            row(8, 25_000, balance = -11_680, "Hotel hold refund"),
        )

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a re-sorted file that cancels out isn't flagged when it may follow more than one held row`() {
        // Given an Account that holds a day's groceries, coffee and lunch
        val coffee = row(8, -550, balance = 84_800, "Coffee")
        val lunch = row(8, -1_450, balance = 83_350, "Lunch")
        val held = imported(
            lunch,
            coffee,
            row(8, -8_420, balance = 85_350, "Groceries"),
            row(2, -6_230, balance = 93_770, "Fuel"),
        )

        // When a file from the coffee on, with a $20.00 transfer that brings it back to $853.50, is sorted oldest first
        val additions = importing(held, coffee, lunch, row(8, 2_000, balance = 85_350, "Transfer in"))

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a file that left a gap inside a held day is flagged again when it is imported again`() {
        // Given an Account that held a day's lunch, then a dinner whose file left out the $60.00 fuel between them
        val dinner = row(8, -8_550, balance = 34_000, "Dinner")
        val held = imported(row(8, -1_450, balance = 48_550, "Lunch")).let { first ->
            first + importing(first, dinner).transactions
        }

        // When the dinner's file is imported again
        val additions = importing(held, dinner)

        // Then it is flagged, for the $400.00 the Account's amounts come to
        assertEquals(
            "The balance at 8 Dec 2026 should be $400.00, but the file says $340.00. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `a file whose row fills the gap its held day had isn't flagged`() {
        // Given an Account that held a day's last row, then the two before its fuel, so that $60.00 was missing
        val shopping = row(8, -8_420, balance = 120_030, "Shopping")
        val coffee = row(8, -550, balance = 134_450, "Coffee")
        val held = imported(shopping).let { first ->
            first + importing(first, coffee, row(8, -45_000, balance = 135_000, "Rent")).transactions.asReversed()
        }

        // When a file from the coffee on is imported, with the fuel
        val additions = importing(held, shopping, row(8, -6_000, balance = 128_450, "Fuel"), coffee)

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a file that fills a gap in the middle of a held day isn't flagged for that day's other rows`() {
        // Given an Account holding a day that started from $100.00, the $10.00 lunch between its other rows missing
        val held = imported(row(5, -2_000, balance = 5_000, "Dinner"), row(5, -2_000, balance = 8_000, "Breakfast"))

        // When a file with the lunch alone is imported
        val additions = importing(held, row(5, -1_000, balance = 7_000, "Lunch"))

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a file made partway through a held day whose amounts cancel out isn't flagged for its later rows`() {
        // Given an Account at $100.00, holding a day sorted oldest first: a $50.00 bill, then its refund
        val held = imported(
            row(1, 10_000, balance = 10_000, "Salary"),
            row(5, -5_000, balance = 5_000, "Bill"),
            row(5, 5_000, balance = 10_000, "Refund"),
        )

        // When a file made before the refund is imported
        val additions = importing(
            held,
            row(5, -5_000, balance = 5_000, "Bill"),
            row(1, 10_000, balance = 10_000, "Salary"),
        )

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a file starting partway through a re-sorted held day that cancels out isn't flagged for its earlier rows`() {
        // Given an Account at $100.00, holding a day sorted oldest first: a $50.00 bill, then its refund
        val held = imported(
            row(1, 10_000, balance = 10_000, "Salary"),
            row(5, -5_000, balance = 5_000, "Bill"),
            row(5, 5_000, balance = 10_000, "Refund"),
        )

        // When a file that starts after the bill is imported
        val additions = importing(held, row(5, 5_000, balance = 10_000, "Refund"))

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a re-sorted file whose rows cancel out isn't flagged for starting partway through a held day`() {
        // Given an Account whose 10 December had fuel, then a $250.00 hold and its refund, ending at $1,757.00
        val held = imported(
            row(10, 25_000, balance = 175_700, "Hotel hold refund"),
            row(10, -25_000, balance = 150_700, "Hotel hold"),
            row(10, -4_300, balance = 175_700, "Fuel"),
            row(1, 80_000, balance = 180_000, "Salary"),
        )

        // When a file of only the hold and its refund is imported, sorted oldest first
        val additions = importing(
            held,
            row(10, -25_000, balance = 150_700, "Hotel hold"),
            row(10, 25_000, balance = 175_700, "Hotel hold refund"),
        )

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `another Account's file re-sorted oldest first is flagged at its newest day`() {
        // Given an Account holding $100.00 at 1 December
        val held = imported(row(1, 10_000, balance = 10_000))

        // When a file re-sorted oldest first is imported, whose rows end at $800.00 on 5 December
        val additions = importing(held, row(3, 1_000, balance = 78_000), row(5, 2_000, balance = 80_000))

        // Then it is flagged there, for the $130.00 expected
        assertEquals(
            "The balance at 5 Dec 2026 should be $130.00, but the file says $800.00. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `another Account's file is flagged though its newest day's amounts cancel out`() {
        // Given an Account holding $100.00 at 1 December
        val held = imported(row(1, 10_000, balance = 10_000))

        // When a file is imported whose newest day went from $800.00 to $850.00 and back
        val additions = importing(
            held,
            row(5, -5_000, balance = 80_000, "Bill"),
            row(5, 5_000, balance = 85_000, "Transfer in"),
        )

        // Then it is flagged, for the $100.00 expected and the $800.00 reported
        assertEquals(
            "The balance at 5 Dec 2026 should be $100.00, but the file says $800.00. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `the next file isn't flagged for a re-sorted one before it, whose oldest day's amounts cancel out`() {
        // Given an Account at $100.00 from a file sorted oldest first, $50.00 going in and out on its first day
        val held = imported(
            row(1, 5_000, balance = 15_000, "Transfer in"),
            row(1, -5_000, balance = 10_000, "Bill"),
        )

        // When the next file, in the bank's own order, is imported
        val additions = importing(held, row(3, -500, balance = 9_000), row(2, -500, balance = 9_500))

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
    }

    @Test
    fun `a flag names the balance the Account's next day tells, when its oldest day's amounts cancel out`() {
        // Given an Account at $95.00, from a file sorted oldest first whose first day ended at $100.00
        val held = imported(
            row(1, 5_000, balance = 15_000, "Transfer in"),
            row(1, -5_000, balance = 10_000, "Bill"),
            row(2, -500, balance = 9_500),
        )

        // When another Account's file is imported, which adds $1.00 and ends at $800.00
        val additions = importing(held, row(5, 100, balance = 80_000))

        // Then the balance expected is $96.00
        assertEquals(
            "The balance at 5 Dec 2026 should be $96.00, but the file says $800.00. The file may be another " +
                "Account's, or transactions may be missing.",
            additions.reason,
        )
    }

    @Test
    fun `a re-sorted file isn't flagged when the amounts of its first two days both cancel out`() {
        // Given an Account that holds nothing
        val held = emptyList<FingerprintedTransaction>()

        // When a file sorted oldest first is imported, which is back at $100.00 after each day's bill and refund
        val additions = importing(
            held,
            row(1, -5_000, balance = 5_000, "Power bill"),
            row(1, 5_000, balance = 10_000, "Power refund"),
            row(2, -4_000, balance = 6_000, "Phone bill"),
            row(2, 4_000, balance = 10_000, "Phone refund"),
        )

        // Then the Import isn't flagged
        assertEquals(null, additions.reason)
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
