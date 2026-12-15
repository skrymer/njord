package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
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
        val transactions = CommBankImporter().read(file)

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
    fun `a description keeps the commas and doubled quotes its quoted field holds`() {
        // Given a row whose description has a comma and a quote in it
        // (the field's closing quote follows its doubled one, so it is spliced in to keep the raw string open)
        val file = """
            "Transaction Date","Description","Amount","Balance"
            "02/12/2026","Transfer to Saver, ""Holiday""${'"'},"-100.00","+520.45"
        """.trimIndent().toByteArray()

        // When the Importer reads it
        val transaction = CommBankImporter().read(file).single()

        // Then the description is the whole field, and a plus-signed balance reads as positive
        assertEquals("Transfer to Saver, \"Holiday\"", transaction.description)
        assertEquals(Cents(52_045), transaction.balance)
    }
}
