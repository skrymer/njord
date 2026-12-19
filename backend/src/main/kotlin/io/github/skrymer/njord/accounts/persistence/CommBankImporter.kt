package io.github.skrymer.njord.accounts.persistence

import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.service.Importer
import org.springframework.stereotype.Component
import java.math.BigDecimal
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.ResolverStyle

/**
 * CommBank's Importer, for NetBank's newer CSV layout: a header row, then every field quoted,
 * `dd/mm/yyyy` dates, a signed amount and the running balance.
 */
@Component
class CommBankImporter : Importer {
    override val institution = Institution.COMMBANK

    override fun read(file: ByteArray): List<ImportedTransaction> =
        file.decodeToString().lineSequence().withIndex().drop(1).filter { it.value.isNotBlank() }
            .map { (index, row) -> transactionOf(row, number = index + 1) }
            .toList()

    /**
     * One row's transaction, refused by its row number alone: the parsers' own messages quote the fields,
     * and the server logs them (ADR 0001).
     */
    private fun transactionOf(row: String, number: Int): ImportedTransaction =
        runCatching {
            val (date, description, amount, balance) = fields(row)
            ImportedTransaction(LocalDate.parse(date, DATE), description, cents(amount), cents(balance))
        }.getOrElse { throw IllegalArgumentException("The file's row $number can't be read") }

    /** The quoted fields of one row, a doubled quote inside one standing for a quote. */
    private fun fields(row: String): List<String> =
        QUOTED.findAll(row).map { it.groupValues[1].replace("\"\"", "\"") }.toList()

    private fun cents(amount: String) = Cents(BigDecimal(amount).movePointRight(2).longValueExact())

    private companion object {
        /** Strict, so a day the month lacks fails rather than moving to the month's last day. */
        val DATE: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/uuuu").withResolverStyle(ResolverStyle.STRICT)
        val QUOTED = Regex(""""((?:[^"]|"")*)"""")
    }
}
