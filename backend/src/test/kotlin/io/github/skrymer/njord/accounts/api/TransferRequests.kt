package io.github.skrymer.njord.accounts.api

import com.jayway.jsonpath.JsonPath
import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult

/** Imports a CommBank file of [rows] into [account], and returns the Import's id. */
fun MockMvcTester.importInto(account: Account, vararg rows: ImportedTransaction): Long {
    val result = importFile(account.id, commBankFile(rows.toList()))
    assertThat(result).hasStatus(201)
    return JsonPath.read<Number>(result.response.contentAsString, "$.id").toLong()
}

/** Undoes the Import, as its details sheet does. */
fun MockMvcTester.requestUndo(import: Long): MvcTestResult =
    post().uri("/api/imports/$import/undo").with(localCaller()).exchange()

/** Pairs the two of [match], as the review sheet does. */
fun MockMvcTester.requestPair(match: Match): MvcTestResult =
    post().uri("/api/transfers/${match.outId}/${match.intoId}").with(localCaller()).exchange()

/** Says the two of [match] are "Not a transfer", as the review sheet does. */
fun MockMvcTester.requestReject(match: Match): MvcTestResult =
    post().uri("/api/rejected-matches/${match.outId}/${match.intoId}").with(localCaller()).exchange()

/** Unpairs the two of [match], as the Transfer's sheet does. */
fun MockMvcTester.requestUnpair(match: Match): MvcTestResult =
    delete().uri("/api/transfers/${match.outId}/${match.intoId}").with(localCaller()).exchange()

/** The id of the Account on the other side of each Transfer among [account]'s transactions in [month]. */
fun MockMvcTester.partnersOf(account: Account, month: String): List<Long> =
    idsOf(account, month, "transfer.account.id")

/** The id of the other side of each Transfer among [account]'s transactions in [month]. */
fun MockMvcTester.partnerTransactionsOf(account: Account, month: String): List<Long> =
    idsOf(account, month, "transfer.id")

/** The id of the other side of each rejected match [account]'s transactions in [month] have. */
fun MockMvcTester.rejectedMatchesOf(account: Account, month: String): List<Long> =
    idsOf(account, month, "rejectedMatches[*].id")

/** The ids of [account]'s transactions in [month], newest first. */
fun MockMvcTester.transactionsOf(account: Account, month: String): List<Long> = idsOf(account, month, "id")

/** The Category of each of [account]'s transactions in [month], newest first. */
fun MockMvcTester.categoriesOf(account: Account, month: String): List<String> = read(account, month, "category")

private fun MockMvcTester.idsOf(account: Account, month: String, field: String) =
    read<Number>(account, month, field).map { it.toLong() }

/** The [field] of each of [account]'s transactions in [month] that has it. */
private fun <T> MockMvcTester.read(account: Account, month: String, field: String): List<T> {
    val result = get().uri("/api/money-in-out/transactions?month=$month").with(localCaller()).exchange()
    assertThat(result).hasStatus(200)
    return JsonPath.read(result.response.contentAsString, "$[?(@.account.id == ${account.id})].$field")
}
