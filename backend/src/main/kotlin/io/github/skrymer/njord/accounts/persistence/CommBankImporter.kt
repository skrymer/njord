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
            Reading.Read(rowsOf(file).map { (index, row) -> transactionOf(row, number = index + 1) })
        } catch (unreadable: Unreadable) {
            Reading.Refused(unreadable.refusal)
        }

    /** The file's rows after CommBank's header, each with its line's index, blank lines left out. */
    private fun rowsOf(file: ByteArray): List<IndexedValue<String>> {
        if (file.isEmpty()) {
            throw Unreadable(Refusal(1, "Header", "Row 1: the file is empty, so it has no CommBank header"))
        }
        val lines = StrictUtf8.decode(file).removePrefix(BYTE_ORDER_MARK).lines()
        val header = try {
            fields(lines.first())
        } catch (_: UncheckedIOException) {
            null
        }
        if (header != HEADER) {
            throw Unreadable(
                Refusal(1, "Header", "Row 1: the header ${shortened(lines.first())} isn't CommBank's"),
            )
        }
        return lines.withIndex().drop(1).filter { it.value.isNotBlank() }
    }

    /**
     * One row's transaction, or the row's refusal. Only the parsers' own failures are caught (CSV, date,
     * number), never anything else a row could throw.
     */
    private fun transactionOf(row: String, number: Int): ImportedTransaction {
        val fields = try {
            fields(row)
        } catch (_: UncheckedIOException) {
            throw Unreadable(Refusal(number, "Fields", "Row $number isn't CSV: it has text outside a field's quotes"))
        }
        if (fields.size != HEADER.size) {
            throw Unreadable(
                Refusal(number, "Fields", "Row $number has ${fields.size} fields, not CommBank's ${HEADER.size}"),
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
            throw Unreadable(Refusal(row, field, "Row $row, $field: ${quoted(value)} has more than two decimal places"))
        }

    /** [value] in quotes, [shortened]. */
    private fun quoted(value: String) = "\"${shortened(value)}\""

    /** [value] shortened to 40 characters, ending in an ellipsis, so a reason stays a line long. */
    private fun shortened(value: String) =
        if (value.length > QUOTED_LENGTH) value.take(QUOTED_LENGTH - 1) + "…" else value

    /** The fields of one row as standard CSV (RFC 4180), quoted or not. */
    private fun fields(row: String): List<String> =
        CSVFormat.RFC4180.parse(StringReader(row)).records.singleOrNull()?.toList().orEmpty()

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

/** A row the Importer can't read: [CommBankImporter.read] turns it into its Refusal, so it never leaves. */
private class Unreadable(val refusal: Refusal) : RuntimeException()

/** A file's text as UTF-8, never with a character replaced. */
private object StrictUtf8 {
    /** The file's text, or its refusal at the first row with a byte that isn't UTF-8. */
    fun decode(file: ByteArray): String =
        try {
            strictly(file)
        } catch (_: CharacterCodingException) {
            val row = lines(file).indexOfFirst { line -> runCatching { strictly(line) }.isFailure } + 1
            throw Unreadable(
                Refusal(row, "Encoding", "Row $row has a byte that isn't UTF-8, so its text can't be read"),
            )
        }

    private fun strictly(bytes: ByteArray) = Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString()

    /** The file's lines as bytes: a line break is the one byte 0x0A in UTF-8, never part of another character. */
    private fun lines(file: ByteArray): List<ByteArray> {
        val lines = mutableListOf<ByteArray>()
        var start = 0
        file.forEachIndexed { index, byte ->
            if (byte == '\n'.code.toByte()) {
                lines += file.copyOfRange(start, index)
                start = index + 1
            }
        }
        return lines + file.copyOfRange(start, file.size)
    }
}
