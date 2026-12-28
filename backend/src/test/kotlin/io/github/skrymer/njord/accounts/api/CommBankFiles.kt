package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.domain.Cents
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.localapi.localCaller
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult
import java.math.BigDecimal
import java.time.format.DateTimeFormatter

private val DATE = DateTimeFormatter.ofPattern("dd/MM/uuuu")

/** A CommBank export of [rows], in the order given. */
fun commBankFile(rows: List<ImportedTransaction>): String {
    val header = """"Transaction Date","Description","Amount","Balance""""
    val lines = rows.map {
        """"${it.date.format(DATE)}","${it.description}","${dollars(it.amount)}","${dollars(it.balance)}""""
    }
    return (listOf(header) + lines).joinToString("\n")
}

private fun dollars(cents: Cents) = BigDecimal.valueOf(cents.value, 2).toPlainString()

/** Sends a file of [content] to be imported into the Account with this id, as the import dialog does. */
fun MockMvcTester.importFile(account: Long, content: String, fileName: String = "made-up.csv"): MvcTestResult =
    post().uri("/api/accounts/$account/imports").with(localCaller())
        .multipart().file(MockMultipartFile("file", fileName, "text/csv", content.toByteArray()))
        .exchange()
