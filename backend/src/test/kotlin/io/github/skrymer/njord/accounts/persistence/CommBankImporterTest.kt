package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.Reading
import io.github.skrymer.njord.accounts.domain.Refusal
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

/** The CommBank Importer: NetBank's newer CSV layout, read into Imported transactions. */
class CommBankImporterTest {
    @Test
    fun `a well-formed file yields its rows as Imported transactions, money in unsigned and money out negative`() {
        // Given a made-up NetBank export, newest first
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "03/12/2026","Salary Acme Pty","2500.00","3120.45"
            "01/12/2026","Coffee Corner","-4.5","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val transactions = transactionsOf(file)

        // Then each row comes back with its date, description, amount and reported balance in cents
        assertEquals(
            listOf(
                ImportedTransaction(LocalDate.of(2026, 12, 3), "Salary Acme Pty", Cents(250_000), Cents(312_045)),
                ImportedTransaction(LocalDate.of(2026, 12, 1), "Coffee Corner", Cents(-450), Cents(62_045)),
            ),
            transactions,
        )
    }

    @Test
    fun `a file whose header isn't CommBank's is refused, naming row 1 and the header found`() {
        // Given a CSV of another bank's layout, with a row CommBank's layout would read
        val file = """
            "Date","Memo","Debit","Total"
            "03/12/2026","Salary Acme Pty","2500.00","3120.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then it is refused at row 1, quoting the header it found
        assertEquals(
            refusedAt(1, "Header", """Row 1: the header ""Date","Memo","Debit","Total"" isn't CommBank's"""),
            reading,
        )
    }

    @Test
    fun `a header with no quotes of its own is still quoted in the reason`() {
        // Given another bank's header, its fields unquoted
        val file = "Date,Memo,Debit,Total\n".toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then its reason quotes the header found
        assertEquals(refusedAt(1, "Header", """Row 1: the header "Date,Memo,Debit,Total" isn't CommBank's"""), reading)
    }

    @Test
    fun `another bank's file is refused for its header even when a later row isn't CSV`() {
        // Given another bank's header, then a row whose quotes don't match
        val file = """
            Date,Memo,Debit,Total
            01/12/2026,"12" pizza",-4.50,620.45
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then it is refused at row 1's header, the first row it couldn't read
        assertEquals(refusedAt(1, "Header", """Row 1: the header "Date,Memo,Debit,Total" isn't CommBank's"""), reading)
    }

    @Test
    fun `an unreadable row is refused before a later row that isn't CSV`() {
        // Given a date the month doesn't have on row 2, then a row whose quotes don't match
        val file = commBankFile(
            """
            31/11/2026,Coffee Corner,-4.50,620.45
            01/12/2026,"12" pizza",-4.50,616.00
            """.trimIndent(),
        ).toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then it is refused at row 2's date, the first row it couldn't read
        assertEquals(
            refusedAt(2, "Transaction Date", """Row 2, Transaction Date: "31/11/2026" isn't a date"""),
            reading,
        )
    }

    @Test
    fun `a header that isn't CSV is refused as one that isn't CommBank's`() {
        // Given a file whose first line has text after a closing quote
        val file = """
            "Transaction Date"x,"Description","Amount","Balance"
            "01/12/2026","Coffee Corner","-4.50","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then it is refused at row 1's header, quoting the header it found
        assertRefusedAt(reading, row = 1, field = "Header", quoted = """"Transaction Date"x,""")
    }

    @Test
    fun `an empty file is refused as one without CommBank's header`() {
        // Given a file of no bytes
        val file = ByteArray(0)

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then it is refused at row 1, for its header
        assertEquals(
            refusedAt(1, "Header", "Row 1: the file is empty, so it has no CommBank header"),
            reading,
        )
    }

    @Test
    fun `a file with CommBank's header and no rows is read, with no transactions, not refused`() {
        // Given an export of a period with no transactions
        val file = """
            |"Transaction Date","Description","Amount","Balance"
            |
        """.trimMargin().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then it reads, with nothing to add
        assertEquals(Reading.Read(emptyList()), reading)
    }

    @Test
    fun `a file re-saved by a spreadsheet, its fields no longer quoted, reads as if they were`() {
        // Given the export as a spreadsheet saves it: quotes only around a field with a comma in it
        val file = """
            Transaction Date,Description,Amount,Balance
            03/12/2026,"Transfer to Saver, Holiday",-100.00,520.45
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the row reads as the quoted export's would
        assertEquals(
            Reading.Read(
                listOf(
                    ImportedTransaction(
                        LocalDate.of(2026, 12, 3),
                        "Transfer to Saver, Holiday",
                        Cents(-10_000),
                        Cents(52_045),
                    ),
                ),
            ),
            reading,
        )
    }

    @Test
    fun `blank lines, between rows or ending the file, are no rows`() {
        // Given an export with a blank line between its rows, ending in a line break
        val file = """
            |"Transaction Date","Description","Amount","Balance"
            |"03/12/2026","Salary Acme Pty","2500.00","3120.45"
            |
            |"01/12/2026","Coffee Corner","-4.5","620.45"
            |
        """.trimMargin().toByteArray()

        // When the Importer reads it
        val transactions = transactionsOf(file)

        // Then only its two rows come back
        assertEquals(listOf("Salary Acme Pty", "Coffee Corner"), transactions.map { it.description })
    }

    @Test
    fun `a description outside ASCII reads as the UTF-8 the export is written in`() {
        // Given a row whose description has accented letters, written as UTF-8
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Café Zoë","-4.50","620.45"
        """.trimIndent().toByteArray(Charsets.UTF_8)

        // When the Importer reads it
        val transaction = transactionsOf(file).single()

        // Then the description holds the same letters
        assertEquals("Café Zoë", transaction.description)
    }

    @Test
    fun `a byte that isn't UTF-8 refuses the file, naming the first row that has one, never replacing it`() {
        // Given a good row, then one saved as Windows-1252, whose é is the byte 0xE9, then another good row
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "03/12/2026","Salary Acme Pty","2500.00","3120.45"
            "01/12/2026","Café Zoë","-4.50","620.45"
            "30/11/2026","Rent","-450.00","624.95"
        """.trimIndent().toByteArray(Charsets.ISO_8859_1)

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at the bad row, not a later one, for its encoding
        assertEquals(
            refusedAt(3, "Encoding", "Row 3 has a byte that isn't UTF-8, so its text can't be read: 0xE9"),
            reading,
        )
    }

    @Test
    fun `a byte that isn't UTF-8 is shown in its reason as hex`() {
        // Given a row holding the Windows-1252 é, the byte 0xE9
        val file = commBankFile(""""01/12/2026","Café","-4.50","620.45"""").toByteArray(Charsets.ISO_8859_1)

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then its reason shows the byte
        assertRefusedAt(reading, row = 2, field = "Encoding", quoted = ": 0xE9")
    }

    @Test
    fun `a NUL character refuses the file, naming the first row that has one, as text that can't be stored`() {
        // Given a good row, then one whose description holds a NUL, valid UTF-8 but no character text holds,
        // then another good row
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "03/12/2026","Salary Acme Pty","2500.00","3120.45"
            "01/12/2026","Sal${'\u0000'}ary","-4.50","620.45"
            "30/11/2026","Rent","-450.00","624.95"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row, for its encoding
        assertEquals(
            refusedAt(3, "Encoding", "Row 3 has a NUL character, 0x00, so its text can't be stored"),
            reading,
        )
    }

    @Test
    fun `a NUL as the file's first byte refuses it at row 1, as text that can't be stored`() {
        // Given a UTF-16 export with no byte-order mark: its first byte is a NUL, and every byte is valid UTF-8
        val file = commBankFile(""""01/12/2026","Coffee Corner","-4.50","620.45"""").toByteArray(Charsets.UTF_16BE)

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at row 1 for the NUL, not for a header holding NULs
        assertEquals(
            refusedAt(1, "Encoding", "Row 1 has a NUL character, 0x00, so its text can't be stored"),
            reading,
        )
    }

    @Test
    fun `a NUL as the file's first byte is the one refused, before a later byte that isn't UTF-8`() {
        // Given a UTF-16 export with no byte-order mark: a NUL first, and its é a lone 0xE9 on row 2
        val file = commBankFile(""""01/12/2026","Café","-4.50","620.45"""").toByteArray(Charsets.UTF_16BE)

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at row 1 for the NUL
        assertEquals(
            refusedAt(1, "Encoding", "Row 1 has a NUL character, 0x00, so its text can't be stored"),
            reading,
        )
    }

    @Test
    fun `a byte that isn't UTF-8 on a row before a NUL is the one refused`() {
        // Given a row holding the Windows-1252 é, the byte 0xE9, then a row whose description holds a NUL
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Café","-4.50","620.45"
            "30/11/2026","R${'\u0000'}ent","-450.00","624.95"
        """.trimIndent().toByteArray(Charsets.ISO_8859_1)

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at the first of them, for the byte
        assertRefusedAt(reading, row = 2, field = "Encoding", quoted = ": 0xE9")
    }

    @Test
    fun `a byte that isn't UTF-8 is named by its row in a file whose lines end in a carriage return alone`() {
        // Given a file saved with old Mac line endings, its third row holding the Windows-1252 byte 0xE9
        val file = listOf(
            """"Transaction Date","Description","Amount","Balance"""",
            """"03/12/2026","Salary Acme Pty","2500.00","3120.45"""",
            """"01/12/2026","Café","-4.50","620.45"""",
        ).joinToString("\r").toByteArray(Charsets.ISO_8859_1)

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at row 3, for its encoding
        assertRefusedAt(reading, row = 3, field = "Encoding", quoted = "UTF-8")
    }

    @Test
    fun `a file starting with UTF-8's byte-order mark reads as one without it`() {
        // Given the export as a spreadsheet saves it with "CSV UTF-8": the bytes EF BB BF before the header
        val file = byteArrayOf(0xEF.toByte(), 0xBB.toByte(), 0xBF.toByte()) + """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Coffee Corner","-4.50","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the header is CommBank's and the row is read
        assertEquals(
            Reading.Read(
                listOf(ImportedTransaction(LocalDate.of(2026, 12, 1), "Coffee Corner", Cents(-450), Cents(62_045))),
            ),
            reading,
        )
    }

    @Test
    fun `a date the month doesn't have refuses the file, quoting it, never moved to a day it has`() {
        // Given a row dated the 31st of February
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "31/02/2026","Coffee Corner","-4.50","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row's date, quoting it
        assertEquals(
            refusedAt(2, "Transaction Date", """Row 2, Transaction Date: "31/02/2026" isn't a date"""),
            reading,
        )
    }

    @Test
    fun `an amount that isn't a number refuses the file, naming the row and field and quoting it`() {
        // Given a good row, then one whose amount has a letter O for a zero
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "03/12/2026","Salary Acme Pty","2500.00","3120.45"
            "01/12/2026","Coffee Corner","-4.5O","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the whole file is refused at that row's amount, quoting it
        assertEquals(
            refusedAt(3, "Amount", """Row 3, Amount: "-4.5O" isn't a number"""),
            reading,
        )
    }

    @Test
    fun `a balance that isn't a number refuses the file, naming the row and field and quoting it`() {
        // Given a row whose balance is blank
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Coffee Corner","-4.50",""
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row's balance, quoting it
        assertRefusedAt(reading, row = 2, field = "Balance", quoted = """Balance: """"")
    }

    @Test
    fun `a row missing a field refuses the file, naming the row and how many fields it has`() {
        // Given a row with no balance
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Coffee Corner","-4.50"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row, for its fields, quoting them
        assertEquals(
            refusedAt(2, "Fields", """Row 2 has 3 fields, not CommBank's 4: "01/12/2026,Coffee Corner,-4.50""""),
            reading,
        )
    }

    @Test
    fun `a row with more fields than CommBank's four refuses the file, never reading the first four`() {
        // Given a row with a fifth field after the balance
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Coffee Corner","-4.50","620.45","extra"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row, for its fields, saying how many it has
        assertRefusedAt(reading, row = 2, field = "Fields", quoted = "5 fields")
    }

    @Test
    fun `text outside a field's quotes refuses the file, naming the row`() {
        // Given a row whose description has text after its closing quote
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Coffee"x,"-4.50","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row, as one that isn't standard CSV, quoting the row
        val reason = """Row 2 isn't CSV, as its quotes don't match: ""01/12/2026","Coffee"x,"-4.50","620.45"""""
        assertEquals(refusedAt(2, "Fields", reason), reading)
    }

    @Test
    fun `a quote never closed refuses the file, saying its quotes don't match and quoting the row`() {
        // Given a row whose description's quote is never closed
        val file = commBankFile(""""01/12/2026","Coffee,"-4.50","620.45"""").toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row, its reason saying the quotes don't match and quoting the row
        val reason = """Row 2 isn't CSV, as its quotes don't match: ""01/12/2026","Coffee,"-4.50","620.45"""""
        assertEquals(refusedAt(2, "Fields", reason), reading)
    }

    @Test
    fun `an amount too large to hold in cents refuses the file as too large, not for its decimals`() {
        // Given a row whose amount, a whole number, overflows once turned into cents
        val file = commBankFile(""""01/12/2026","Coffee Corner","99999999999999999999","620.45"""").toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row's amount, as too large
        assertEquals(
            refusedAt(2, "Amount", """Row 2, Amount: "99999999999999999999" is too large"""),
            reading,
        )
    }

    @Test
    fun `an amount too large to hold in cents is too large even with its two decimal places`() {
        // Given a row whose amount has two decimal places and overflows once turned into cents
        val file = commBankFile(""""01/12/2026","Coffee Corner","99999999999999999.99","620.45"""").toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row's amount, as too large
        assertEquals(
            refusedAt(2, "Amount", """Row 2, Amount: "99999999999999999.99" is too large"""),
            reading,
        )
    }

    @Test
    fun `an amount with more than two decimal places refuses the file, never rounding it`() {
        // Given a row whose amount has a tenth of a cent
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Coffee Corner","-4.505","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row's amount, quoting it
        assertEquals(
            refusedAt(2, "Amount", """Row 2, Amount: "-4.505" has more than two decimal places"""),
            reading,
        )
    }

    @Test
    fun `any value a reason quotes, over 40 characters, is shortened to its first 39 and an ellipsis`() {
        // Given a header, a date, an amount and an over-precise amount, each over 40 characters
        val longHeader = """"Date","Narrative","Debit Amount","Balance""""
        val date = "Paid on the first of December, at the bank"
        val amount = "-4.50 paid at the corner cafe on Main St."
        val precise = "-4.50000000000000000000000000000000000001"
        val cases = listOf(
            Triple("$longHeader\n" + """"18/12/2026","Rent","1500.00","2100.00"""", 1, longHeader),
            Triple(commBankFile(""""$date","Coffee Corner","-4.50","620.45""""), 2, date),
            Triple(commBankFile(""""01/12/2026","Coffee Corner","$amount","620.45""""), 2, amount),
            Triple(commBankFile(""""01/12/2026","Coffee Corner","$precise","620.45""""), 2, precise),
        )

        for ((file, row, value) in cases) {
            // When the Importer reads the file
            val reading = CommBankImporter().read(file.toByteArray())

            // Then its reason, at that row, quotes the value's first 39 characters and an ellipsis, not the rest
            assertTrue(value.length > 40, value)
            val refusal = assertIs<Reading.Refused>(reading).refusal
            assertEquals(row, refusal.row, value)
            assertContains(refusal.reason, value.take(39) + "…")
            assertFalse(value in refusal.reason, value)
        }
    }

    @Test
    fun `a quoted value is shortened by its characters, never cutting one in half`() {
        // Given a date of 38 letters, an emoji (two UTF-16 units) and two more letters: 41 characters
        val value = "a".repeat(38) + "😀" + "zz"
        val file = commBankFile(""""$value","Coffee Corner","-4.50","620.45"""").toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the reason quotes its first 39 characters, the emoji whole, and an ellipsis
        assertRefusedAt(reading, row = 2, field = "Transaction Date", quoted = "\"${"a".repeat(38)}😀…\"")
    }

    @Test
    fun `a quoted value of 40 characters is quoted whole`() {
        // Given a row whose amount is 40 characters of text
        val value = "-4.50 paid at the corner cafe on Main St"
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Coffee Corner","$value","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the reason quotes all of it
        assertEquals(40, value.length)
        assertRefusedAt(reading, row = 2, field = "Amount", quoted = "\"$value\"")
    }

    @Test
    fun `a description keeps the commas and doubled quotes its quoted field holds`() {
        // Given a row whose description has a comma and a quote in it
        // (the field's closing quote follows its doubled one, so it is spliced in to keep the raw string open)
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "02/12/2026","Transfer to Saver, ""Holiday""${'"'},"-100.00","+520.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val transaction = transactionsOf(file).single()

        // Then the description is the whole field, and a plus-signed balance reads as positive
        assertEquals("Transfer to Saver, \"Holiday\"", transaction.description)
        assertEquals(Cents(52_045), transaction.balance)
    }

    @Test
    fun `a quoted description holding a line break reads as one row`() {
        // Given a row whose quoted description runs onto a second line, then another row
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "03/12/2026","Coffee
            Corner","-4.50","620.45"
            "01/12/2026","Rent","-450.00","624.95"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the description keeps its line break, and the next row is its own transaction
        assertEquals(
            Reading.Read(
                listOf(
                    ImportedTransaction(LocalDate.of(2026, 12, 3), "Coffee\nCorner", Cents(-450), Cents(62_045)),
                    ImportedTransaction(LocalDate.of(2026, 12, 1), "Rent", Cents(-45_000), Cents(62_495)),
                ),
            ),
            reading,
        )
    }

    @Test
    fun `a row after a quoted line break is named by the line it starts on`() {
        // Given a description running onto a second line, then an amount that isn't a number on line 4
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "03/12/2026","Coffee
            Corner","-4.50","620.45"
            "01/12/2026","Rent","-45O.00","624.95"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at row 4, the line the bad row starts on
        assertRefusedAt(reading, row = 4, field = "Amount", quoted = "\"-45O.00\"")
    }

    /** The transactions the Importer reads from [file], which it must not refuse. */
    private fun transactionsOf(file: ByteArray) = assertIs<Reading.Read>(CommBankImporter().read(file)).transactions

    /** A file's refusal at [row]'s [field], for [reason]. */
    private fun refusedAt(row: Int, field: String, reason: String) = Reading.Refused(Refusal(row, field, reason))

    /** A file of CommBank's header and [row]. */
    private fun commBankFile(row: String) = """"Transaction Date","Description","Amount","Balance"""" + "\n" + row

    /** That [reading] refuses the file at [row]'s [field], its reason quoting [quoted]. */
    private fun assertRefusedAt(reading: Reading, row: Int, field: String, quoted: String) {
        val refusal = assertIs<Reading.Refused>(reading).refusal
        assertEquals(row to field, refusal.row to refusal.field)
        assertContains(refusal.reason, quoted)
    }
}
