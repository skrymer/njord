package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.Reading
import io.github.skrymer.njord.accounts.domain.Refusal
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals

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
            refusedAt(1, "Header", """Row 1: the header "Date","Memo","Debit","Total" isn't CommBank's"""),
            reading,
        )
    }

    @Test
    fun `a header over 40 characters is quoted shortened to 40, ending in an ellipsis`() {
        // Given a RaboDirect export, whose header is 43 characters
        val file = """
            "Date","Narrative","Debit Amount","Balance"
            "18/12/2026","Rent Smith St","1500.00","2100.00"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the reason quotes the header's first 39 characters and an ellipsis
        assertEquals(
            refusedAt(1, "Header", """Row 1: the header "Date","Narrative","Debit Amount","Bala… isn't CommBank's"""),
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

        // Then it is refused at row 1, quoting the header it found
        assertEquals(
            refusedAt(1, "Header", """Row 1: the header "Transaction Date"x,"Description","Amou… isn't CommBank's"""),
            reading,
        )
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
        // Given a good row, then one saved as Windows-1252, whose é is the byte 0xE9
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "03/12/2026","Salary Acme Pty","2500.00","3120.45"
            "01/12/2026","Café Zoë","-4.50","620.45"
        """.trimIndent().toByteArray(Charsets.ISO_8859_1)

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the file is refused at that row, for its encoding
        assertEquals(
            refusedAt(3, "Encoding", "Row 3 has a byte that isn't UTF-8, so its text can't be read"),
            reading,
        )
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
            Reading.Refused(Refusal(row = 3, field = "Amount", reason = """Row 3, Amount: "-4.5O" isn't a number""")),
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
        assertEquals(
            Reading.Refused(Refusal(row = 2, field = "Balance", reason = """Row 2, Balance: "" isn't a number""")),
            reading,
        )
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

        // Then the file is refused at that row, for its fields
        assertEquals(
            Reading.Refused(Refusal(row = 2, field = "Fields", reason = "Row 2 has 3 fields, not CommBank's 4")),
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

        // Then the file is refused at that row, for its fields
        assertEquals(
            Reading.Refused(Refusal(row = 2, field = "Fields", reason = "Row 2 has 5 fields, not CommBank's 4")),
            reading,
        )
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

        // Then the file is refused at that row, as one that isn't standard CSV
        assertEquals(
            refusedAt(2, "Fields", "Row 2 isn't CSV: it has text outside a field's quotes"),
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
    fun `a quoted value over 40 characters is shortened to 40, ending in an ellipsis`() {
        // Given a row whose amount is 41 characters of text
        val value = "-4.50 paid at the corner cafe on Main St."
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Coffee Corner","$value","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the reason quotes its first 39 characters and an ellipsis
        assertEquals(41, value.length)
        assertEquals(
            refusedAt(2, "Amount", """Row 2, Amount: "-4.50 paid at the corner cafe on Main S…" isn't a number"""),
            reading,
        )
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
        assertEquals(
            Reading.Refused(Refusal(row = 2, field = "Amount", reason = """Row 2, Amount: "$value" isn't a number""")),
            reading,
        )
    }

    @Test
    fun `a date over 40 characters is quoted shortened to 40`() {
        // Given a row whose date field holds a sentence
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "Paid on the first of December, at the bank","Coffee Corner","-4.50","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the reason quotes the date's first 39 characters and an ellipsis
        assertEquals(
            Reading.Refused(
                Refusal(
                    row = 2,
                    field = "Transaction Date",
                    reason = """Row 2, Transaction Date: "Paid on the first of December, at the b…" isn't a date""",
                ),
            ),
            reading,
        )
    }

    @Test
    fun `an over-precise amount over 40 characters is quoted shortened to 40`() {
        // Given a row whose amount has 37 decimal places, 41 characters in all
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "01/12/2026","Coffee Corner","-4.50000000000000000000000000000000000001","620.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val reading = CommBankImporter().read(file)

        // Then the reason quotes the amount's first 39 characters and an ellipsis
        assertEquals(
            refusedAt(
                2,
                "Amount",
                """Row 2, Amount: "-4.500000000000000000000000000000000000…" has more than two decimal places""",
            ),
            reading,
        )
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

    /** The transactions the Importer reads from [file], which it must not refuse. */
    private fun transactionsOf(file: ByteArray) = (CommBankImporter().read(file) as Reading.Read).transactions

    /** A file's refusal at [row]'s [field], for [reason]. */
    private fun refusedAt(row: Int, field: String, reason: String) = Reading.Refused(Refusal(row, field, reason))
}
