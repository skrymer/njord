package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.domain.Reading
import io.github.skrymer.njord.accounts.domain.Refusal
import io.github.skrymer.njord.accounts.service.Importer
import org.apache.commons.csv.CSVFormat
import org.springframework.stereotype.Component
import java.io.StringReader
import java.io.UncheckedIOException
import java.math.BigDecimal
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.time.format.ResolverStyle

/**
 * CommBank's Importer, for NetBank's newer CSV layout: a header row, then `dd/mm/yyyy` dates, a signed
 * amount and the running balance, as standard CSV whether or not a field is quoted.
 */
@Component
class CommBankImporter : Importer {
    override val institution = Institution.COMMBANK

    override fun read(file: ByteArray): Reading =
        try {
            Reading.Read(rowsOf(file).map(::transactionOf).toList())
        } catch (unreadable: Unreadable) {
            Reading.Refused(unreadable.refusal)
        }

    /** The file's rows after CommBank's header, blank lines left out, each read only as it's reached. */
    private fun rowsOf(file: ByteArray): Sequence<Row> {
        if (file.isEmpty()) {
            throw Unreadable(Refusal(1, "Header", "Row 1: the file is empty, so it has no CommBank header"))
        }
        val text = StrictUtf8.decode(file).removePrefix(BYTE_ORDER_MARK)
        val lines = text.lines()
        val headerRefusal = Refusal(1, "Header", "Row 1: the header ${quoted(lines.first())} isn't CommBank's")
        val rows = rowsOf(text) { number ->
            if (number == 1) {
                headerRefusal
            } else {
                val row = quoted(lines[number - 1])
                Refusal(number, "Fields", "Row $number isn't CSV, as its quotes don't match: $row")
            }
        }
        if (rows.firstOrNull()?.fields != HEADER) throw Unreadable(headerRefusal)
        return rows.drop(1).filterNot { it.fields.singleOrNull()?.isBlank() == true }
    }

    /**
     * [text]'s rows as standard CSV (RFC 4180), quoted or not, each numbered by the line it starts on, a
     * quoted line break included; a row that isn't CSV is refused with [notCsv] of its number.
     */
    private fun rowsOf(text: String, notCsv: (Int) -> Refusal): Sequence<Row> = sequence {
        val parser = CSVFormat.RFC4180.parse(StringReader(text))
        val records = parser.iterator()
        while (true) {
            val number = parser.currentLineNumber.toInt() + 1
            val record = try {
                if (records.hasNext()) records.next() else break
            } catch (_: UncheckedIOException) {
                throw Unreadable(notCsv(number))
            }
            yield(Row(number, record.toList()))
        }
    }

    /**
     * One row's transaction, or the row's refusal. Only the parsers' own failures are caught (date,
     * number), never anything else a row could throw.
     */
    private fun transactionOf(row: Row): ImportedTransaction {
        val (number, fields) = row
        if (fields.size != HEADER.size) {
            throw Unreadable(
                Refusal(
                    number,
                    "Fields",
                    "Row $number has ${fields.size} fields, not CommBank's ${HEADER.size}: " +
                        quoted(fields.joinToString(",")),
                ),
            )
        }
        val date = dateOf(fields.first(), number)
        val amount = numberOf(fields[2], number, "Amount")
        val balance = numberOf(fields[3], number, "Balance")
        return ImportedTransaction(date, fields[1], amount, balance)
    }

    private fun dateOf(value: String, row: Int): LocalDate =
        try {
            LocalDate.parse(value, DATE)
        } catch (_: DateTimeParseException) {
            throw Unreadable(
                Refusal(row, "Transaction Date", "Row $row, Transaction Date: ${quoted(value)} isn't a date"),
            )
        }

    private fun numberOf(value: String, row: Int, field: String): Cents =
        try {
            cents(value)
        } catch (_: NumberFormatException) {
            throw Unreadable(Refusal(row, field, "Row $row, $field: ${quoted(value)} isn't a number"))
        } catch (_: ArithmeticException) {
            val fault = if (BigDecimal(value).stripTrailingZeros().scale() > 2) {
                "has more than two decimal places"
            } else {
                "is too large"
            }
            throw Unreadable(Refusal(row, field, "Row $row, $field: ${quoted(value)} $fault"))
        }

    /** [value] in quotes, [shortened]. */
    private fun quoted(value: String) = "\"${shortened(value)}\""

    /**
     * [value] shortened to 40 characters, ending in an ellipsis, so a reason stays a line long; counted in code
     * points, so an emoji's surrogate pair is never cut in half.
     */
    private fun shortened(value: String) =
        if (value.codePointCount(0, value.length) > QUOTED_LENGTH) {
            value.substring(0, value.offsetByCodePoints(0, QUOTED_LENGTH - 1)) + "…"
        } else {
            value
        }

    private fun cents(amount: String) = Cents(BigDecimal(amount).movePointRight(2).longValueExact())

    private companion object {
        val HEADER = listOf("Transaction Date", "Description", "Amount", "Balance")
        const val QUOTED_LENGTH = 40

        /** What UTF-8's byte-order mark, EF BB BF, decodes to; a spreadsheet's "CSV UTF-8" starts with it. */
        const val BYTE_ORDER_MARK = "﻿"

        /** Strict, so a day the month lacks fails rather than moving to the month's last day. */
        val DATE: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/uuuu").withResolverStyle(ResolverStyle.STRICT)
    }
}

/** One CSV row of a file: the line it starts on, and its fields. */
private data class Row(val number: Int, val fields: List<String>)

/** A row the Importer can't read: [CommBankImporter.read] turns it into its Refusal, so it never leaves. */
private class Unreadable(val refusal: Refusal) : RuntimeException()

/** A file's text as UTF-8, never with a character replaced, and holding nothing a database's text can't. */
private object StrictUtf8 {
    /**
     * The file's text, or its refusal at the first row with a byte that isn't UTF-8 or a NUL, which is valid
     * UTF-8 but no PostgreSQL text holds.
     */
    fun decode(file: ByteArray): String {
        val nul = file.indexOf(0)
        val bytes = ByteBuffer.wrap(file)
        return try {
            val text = Charsets.UTF_8.newDecoder().decode(bytes).toString()
            if (nul >= 0) throw Unreadable(refusalAt(file, nul))
            text
        } catch (_: CharacterCodingException) {
            // The decoder stops at the bad byte, so the text before it decodes; a NUL before it comes first.
            throw Unreadable(refusalAt(file, if (nul in 0 until bytes.position()) nul else bytes.position()))
        }
    }

    /** The refusal for the NUL or the byte that isn't UTF-8 at [position], at its row. */
    private fun refusalAt(file: ByteArray, position: Int): Refusal {
        val row = String(file, 0, position, Charsets.UTF_8).lines().size
        val byte = "0x%02X".format(file[position])
        return if (file[position] == 0.toByte()) {
            Refusal(row, "Encoding", "Row $row has a NUL character, $byte, so its text can't be stored")
        } else {
            Refusal(row, "Encoding", "Row $row has a byte that isn't UTF-8, so its text can't be read: $byte")
        }
    }
}
