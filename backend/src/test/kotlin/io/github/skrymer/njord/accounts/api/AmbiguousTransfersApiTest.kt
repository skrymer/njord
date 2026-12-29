package io.github.skrymer.njord.accounts.api

import com.jayway.jsonpath.DocumentContext
import com.jayway.jsonpath.JsonPath
import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.nextCents
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester
import java.time.LocalDate

/** What the user is asked to pair: the ambiguous Transfers across every Account and all held history. */
@SpringBootTest
@AutoConfigureMockMvc
class AmbiguousTransfersApiTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    @Test
    fun `identical rows are each listed, and pairing either takes the group off the list`() {
        // Given money out of Everyday, and two identical rows into Saver the next day
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        val into = importedTransaction(DAY.plusDays(1), cents, "Transfer from Everyday")
        imports.storeImport(everyday, importedTransaction(DAY, -cents, "Transfer to Saver"))
        imports.storeImport(saver, into, into)
        val out = mvc.transactionsOf(everyday, MONTH).single()
        val twins = mvc.transactionsOf(saver, MONTH)

        // When the ambiguous Transfers are read, and again once the user paired Everyday's with one of the two
        val group = groupsOf(everyday).single()
        mvc.requestPair(Match(out, twins.first()))
        val after = groupsOf(everyday)

        // Then Everyday's is beside both, each naming its candidates, and then there is no group
        assertThat(group.read<Number>("$.amountCents").toLong()).isEqualTo(cents)
        assertThat(group.read<List<String>>("$.outs[*].description")).containsExactly("Transfer to Saver")
        assertThat(group.read<List<String>>("$.outs[*].date")).containsExactly("2026-05-14")
        assertThat(group.ids("$.outs[*].candidateIds[*]")).containsExactlyInAnyOrderElementsOf(twins)
        assertThat(group.ids("$.intos[*].id")).containsExactlyInAnyOrderElementsOf(twins)
        assertThat(group.ids("$.intos[*].candidateIds[*]")).containsExactly(out, out)
        assertThat(after).isEmpty()
    }

    @Test
    fun `pairing either of two identical rows changes the month's totals the same`() {
        val changes = listOf(0, 1).map { twin ->
            // Given an amount out of Everyday, and two identical rows of it into Saver the next day
            val (everyday, saver) = List(2) { accounts.storeAccount() }
            val cents = nextCents()
            val into = importedTransaction(DAY.plusDays(1), cents)
            imports.storeImport(everyday, importedTransaction(DAY, -cents))
            imports.storeImport(saver, into, into)
            val match = Match(mvc.transactionsOf(everyday, MONTH).single(), mvc.transactionsOf(saver, MONTH)[twin])
            val before = totals()

            // When the user pairs Everyday's with one of the two
            assertThat(mvc.requestPair(match)).hasStatus(200)
            totals().zip(before) { now, then -> (now - then) to cents }
        }

        // Then either way the amount left Money in, and left Money out, which is below zero
        for ((moneyIn, moneyOut) in changes) {
            assertThat(moneyIn.first).isEqualTo(-moneyIn.second)
            assertThat(moneyOut.first).isEqualTo(moneyOut.second)
        }
    }

    @Test
    fun `a rejected match leaves the group the two others that fit, and is offered no more`() {
        // Given money out of Everyday that fits three, on Saver, Rabo and Joint
        val (everyday, saver, rabo, joint) = List(4) { accounts.storeAccount() }
        val cents = nextCents()
        imports.storeImport(everyday, importedTransaction(DAY, -cents))
        listOf(saver, rabo, joint).forEach { imports.storeImport(it, importedTransaction(DAY, cents)) }
        val (out, into) = listOf(everyday, saver).map { mvc.transactionsOf(it, MONTH).single() }

        // When the user says Everyday's and Saver's are not a transfer
        mvc.requestReject(Match(out, into))

        // Then Everyday's is still in a group, beside Rabo's and Joint's alone
        assertThat(groupsOf(everyday).single().ids("$.intos[*].account.id"))
            .containsExactlyInAnyOrder(rabo.id, joint.id)
    }

    @Test
    fun `a candidate a later Import adds leaves the pair the user made, and isn't listed`() {
        // Given money out of Everyday that the user paired with one of Saver's two identical rows
        val (everyday, saver, rabo) = List(3) { accounts.storeAccount() }
        val cents = nextCents()
        val into = importedTransaction(DAY.plusDays(1), cents)
        imports.storeImport(everyday, importedTransaction(DAY, -cents))
        imports.storeImport(saver, into, into)
        val out = mvc.transactionsOf(everyday, MONTH).single()
        val picked = mvc.transactionsOf(saver, MONTH).first()
        mvc.requestPair(Match(out, picked))

        // When a later Import brings Rabo's, which fits Everyday's too
        mvc.importInto(rabo, importedTransaction(DAY.plusDays(2), cents))

        // Then the pair stays, and Rabo's is in no Transfer and in no group
        assertThat(mvc.partnerTransactionsOf(everyday, MONTH)).containsExactly(picked)
        assertThat(mvc.partnersOf(rabo, MONTH)).isEmpty()
        assertThat(groupsOf(everyday) + groupsOf(saver) + groupsOf(rabo)).isEmpty()
    }

    /** The groups that hold one of [account]'s transactions. */
    private fun groupsOf(account: Account): List<DocumentContext> {
        val result = mvc.get().uri("/api/transfers/ambiguous").with(localCaller()).exchange()
        assertThat(result).hasStatus(200)
        return JsonPath.read<List<Any>>(result.response.contentAsString, "$").map(JsonPath::parse)
            .filter { account.id in it.ids("$.outs[*].account.id") + it.ids("$.intos[*].account.id") }
    }

    /** [MONTH]'s Money in and Money out in cents, across every Account. */
    private fun totals(): List<Long> {
        val result = mvc.get().uri("/api/money-in-out?today=$DAY").with(localCaller()).exchange()
        val month = JsonPath.parse(result.response.contentAsString).read<List<Any>>("$.months").last()
        return listOf("moneyInCents", "moneyOutCents").map { JsonPath.read<Number>(month, "$.$it").toLong() }
    }

    private fun DocumentContext.ids(path: String) = read<List<Number>>(path).map { it.toLong() }

    private companion object {
        const val MONTH = "2026-05"
        val DAY: LocalDate = LocalDate.of(2026, 5, 14)
    }
}
