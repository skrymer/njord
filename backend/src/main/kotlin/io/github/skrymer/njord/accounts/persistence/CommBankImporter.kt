package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.service.Importer
import org.springframework.stereotype.Component
import java.math.BigDecimal
import java.time.LocalDate
import java.time.format.DateTimeFormatter

/**
 * CommBank's Importer, for NetBank's newer CSV layout: a header row, then every field quoted,
 * `dd/mm/yyyy` dates, a signed amount and the running balance.
 */
@Component
class CommBankImporter : Importer {
    override val institution = Institution.COMMBANK

    override fun read(file: ByteArray): List<ImportedTransaction> =
        file.decodeToString().lines().withIndex().drop(1).filter { it.value.isNotBlank() }.map { (index, line) ->
            val (date, description, amount, balance) = fields(line)
            ImportedTransaction(date(date, row = index + 1), description, cents(amount), cents(balance))
        }

    /**
     * The row's date, refused by its row number alone: the parser's own message quotes the field, and the
     * server logs it (ADR 0001).
     */
    private fun date(text: String, row: Int): LocalDate =
        runCatching { LocalDate.parse(text, DATE) }
            .getOrElse { throw IllegalArgumentException("The file's row $row can't be read") }

    /** The quoted fields of one line, a doubled quote inside one standing for a quote. */
    private fun fields(line: String): List<String> =
        QUOTED.findAll(line).map { it.groupValues[1].replace("\"\"", "\"") }.toList()

    private fun cents(amount: String) = Cents(BigDecimal(amount).movePointRight(2).longValueExact())

    private companion object {
        val DATE: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy")
        val QUOTED = Regex(""""((?:[^"]|"")*)"""")
    }
}
