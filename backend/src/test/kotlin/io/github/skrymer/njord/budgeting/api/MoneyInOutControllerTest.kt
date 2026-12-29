package io.github.skrymer.njord.budgeting.api

import com.jayway.jsonpath.JsonPath
import io.github.skrymer.njord.accounts.importedTransaction
import io.github.skrymer.njord.accounts.nextAccountName
import io.github.skrymer.njord.accounts.nextCents
import io.github.skrymer.njord.accounts.pairBetween
import io.github.skrymer.njord.accounts.service.AccountRepository
import io.github.skrymer.njord.accounts.service.ImportRepository
import io.github.skrymer.njord.accounts.service.TransferRepository
import io.github.skrymer.njord.accounts.storeAccount
import io.github.skrymer.njord.accounts.storeImport
import io.github.skrymer.njord.jooq.tables.references.IMPORTED_TRANSACTION
import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.jooq.DSLContext
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester
import java.time.LocalDate

/**
 * Money in and Money out per month, `GET /api/money-in-out`, which the Money in & out screen's chart and stat cards
 * read. The tests share one database with every other test's rows, so each compares the summary before and after
 * storing its own.
 */
@SpringBootTest
@AutoConfigureMockMvc
class MoneyInOutControllerTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Autowired
    lateinit var accounts: AccountRepository

    @Autowired
    lateinit var imports: ImportRepository

    @Autowired
    lateinit var transfers: TransferRepository

    @Autowired
    lateinit var dsl: DSLContext

    @Test
    fun `the summary is the 12 months ending with the client's, each with its Money in, Money out and Net`() {
        // Given the client's day is 2 January 2027 (the server's clock is still in 2026)
        val today = "2027-01-02"
        val before = summary(today)

        // When two Accounts' transactions are imported: January in and out on each, one in December, one too old
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        imports.storeImport(
            everyday,
            importedTransaction(LocalDate.of(2027, 1, 1), 100_000),
            importedTransaction(LocalDate.of(2026, 12, 31), -2_000),
            importedTransaction(LocalDate.of(2026, 1, 31), -7_000),
        )
        imports.storeImport(saver, importedTransaction(LocalDate.of(2027, 1, 2), -30_000))
        val after = summary(today)

        // Then the months run from February 2026 to January 2027, and only December and January changed
        assertThat(after.map { it.month }).isEqualTo((2..12).map { "2026-%02d".format(it) } + "2027-01")
        val changes = after.zip(before) { now, then -> now - then }.filter { it.isChange() }
        assertThat(changes).containsExactly(
            Month("2026-12", moneyIn = 0, moneyOut = -2_000, net = -2_000),
            Month("2027-01", moneyIn = 100_000, moneyOut = -30_000, net = 70_000),
        )
    }

    @Test
    fun `the summary's totals are its 12 months' Money in, Money out and Net together`() {
        // Given the totals of the 12 months ending with January 2027
        val today = "2027-01-02"
        val before = totals(today)

        // When a salary, a December purchase and one from the month before the 12 are imported
        imports.storeImport(
            accounts.storeAccount(),
            importedTransaction(LocalDate.of(2027, 1, 1), 100_000),
            importedTransaction(LocalDate.of(2026, 12, 31), -32_000),
            importedTransaction(LocalDate.of(2026, 1, 31), -7_000),
        )
        val after = totals(today)

        // Then the salary and December's purchase count in them, and the older purchase doesn't
        assertThat(after.mapValues { (figure, cents) -> cents - before.getValue(figure) }).isEqualTo(
            mapOf("moneyInCents" to 100_000L, "moneyOutCents" to -32_000L, "netCents" to 68_000L),
        )
    }

    @Test
    fun `a month's transactions each have their date, description, Account, amount and the Uncategorised Category`() {
        // Given an Account with a purchase in November 2026 and one in October
        val account = accounts.storeAccount()
        imports.storeImport(
            account,
            importedTransaction(LocalDate.of(2026, 11, 3), -450, description = "Coffee Corner"),
            importedTransaction(LocalDate.of(2026, 10, 31), -8_000, description = "Fuel"),
        )

        // When November's transactions are listed
        val result = mvc.get().uri("/api/money-in-out/transactions?month=2026-11").with(localCaller()).exchange()

        // Then the Account's one November purchase is listed under its stored id, Uncategorised and in no Transfer
        assertThat(result).hasStatus(200)
        val body = result.response.contentAsString
        val own: List<Map<String, Any>> = JsonPath.read(body, "$[?(@.account.id == ${account.id})]")
        val november = dsl.select(IMPORTED_TRANSACTION.ID).from(IMPORTED_TRANSACTION)
            .where(IMPORTED_TRANSACTION.ACCOUNT_ID.eq(account.id), IMPORTED_TRANSACTION.DESCRIPTION.eq("Coffee Corner"))
            .fetchSingle(IMPORTED_TRANSACTION.ID)
        assertThat(own).hasSize(1)
        assertThat(JsonPath.parse(own.single()).jsonString()).isEqualTo(
            """{"id":$november,"date":"2026-11-03","description":"Coffee Corner",""" +
                """"account":{"id":${account.id},"name":"${account.name}","institution":"COMMBANK"},""" +
                """"amountCents":-450,"category":"Uncategorised","transfer":null,"rejectedMatches":[]}""",
        )
    }

    @Test
    fun `a paired Transfer's sides keep their Category, name each other's Account, and are in no total`() {
        // Given a transfer from one Account to another in October 2025, paired
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val before = summary("2025-10-31").last()
        val cents = nextCents()
        imports.storeImport(everyday, importedTransaction(LocalDate.of(2025, 10, 7), -cents))
        imports.storeImport(saver, importedTransaction(LocalDate.of(2025, 10, 8), cents))
        transfers.pairBetween(everyday, saver)

        // When October's transactions and the summary are read
        val result = mvc.get().uri("/api/money-in-out/transactions?month=2025-10").with(localCaller()).exchange()
        val after = summary("2025-10-31").last()

        // Then each side is Uncategorised, with the other's Account as its Transfer's
        val month = JsonPath.parse(result.response.contentAsString)
        for ((own, other) in listOf(everyday to saver, saver to everyday)) {
            val side = "$[?(@.account.id == ${own.id})]"
            assertThat(month.read<List<String>>("$side.category")).containsExactly("Uncategorised")
            assertThat(month.read<List<String>>("$side.transfer.account.name")).containsExactly(other.name)
        }
        // and October's totals are what they were
        assertThat(after).isEqualTo(before)
    }

    @Test
    fun `a paired Transfer's side carries the other side, though that is in another month`() {
        // Given a transfer that left one Account on October 2024's last day and reached another in November, paired
        val everyday = accounts.storeAccount()
        val saver = accounts.storeAccount()
        val cents = nextCents()
        imports.storeImport(everyday, importedTransaction(LocalDate.of(2024, 10, 31), -cents, "To savings"))
        imports.storeImport(saver, importedTransaction(LocalDate.of(2024, 11, 1), cents, "From Everyday"))
        transfers.pairBetween(everyday, saver)

        // When October's transactions are read
        val result = mvc.get().uri("/api/money-in-out/transactions?month=2024-10").with(localCaller()).exchange()

        // Then Everyday's side carries Saver's: its stored id, date, description, Account and signed amount
        val into = dsl.select(IMPORTED_TRANSACTION.ID).from(IMPORTED_TRANSACTION)
            .where(IMPORTED_TRANSACTION.ACCOUNT_ID.eq(saver.id))
            .fetchSingle(IMPORTED_TRANSACTION.ID)
        val month = JsonPath.parse(result.response.contentAsString)
        val other = month.read<List<Any>>("$[?(@.account.id == ${everyday.id})].transfer").single()
        assertThat(JsonPath.parse(other).jsonString()).isEqualTo(
            """{"id":$into,"date":"2024-11-01","description":"From Everyday",""" +
                """"account":{"id":${saver.id},"name":"${saver.name}","institution":"COMMBANK"},""" +
                """"amountCents":$cents}""",
        )
    }

    @Test
    fun `a month's transactions are newest first, then by Account name in any case, then in the bank's own order`() {
        // Given a lowercase-named Account and another, with several September 2026 rows on the same day
        val alpha = accounts.storeAccount(nextAccountName("alpha"))
        val beta = accounts.storeAccount(nextAccountName("Beta"))
        val tenth = LocalDate.of(2026, 9, 10)
        imports.storeImport(
            beta,
            importedTransaction(tenth, -100, description = "B1"),
            importedTransaction(tenth, -200, description = "B2"),
            importedTransaction(LocalDate.of(2026, 9, 3), -300, description = "B3"),
        )
        imports.storeImport(alpha, importedTransaction(LocalDate.of(2026, 9, 20), -400, description = "A2"))
        imports.storeImport(beta, importedTransaction(tenth, -500, description = "B4"))
        imports.storeImport(alpha, importedTransaction(tenth, -600, description = "A1"))

        // When September's transactions are listed
        val result = mvc.get().uri("/api/money-in-out/transactions?month=2026-09").with(localCaller()).exchange()

        // Then the newest day leads; on the 10th alpha comes before Beta, whose later Import leads its file order
        assertThat(result).hasStatus(200)
        val own: List<String> = JsonPath.read(
            result.response.contentAsString,
            "$[?(@.account.id in [${alpha.id}, ${beta.id}])].description",
        )
        assertThat(own).containsExactly("A2", "A1", "B4", "B1", "B2", "B3")
    }

    @Test
    fun `a month's transactions run from its first day to its last, and no further`() {
        // Given an Account with a transaction on each side of August 2026's first and last days
        val account = accounts.storeAccount()
        imports.storeImport(
            account,
            importedTransaction(LocalDate.of(2026, 9, 1), -100, description = "September 1"),
            importedTransaction(LocalDate.of(2026, 8, 31), -200, description = "August 31"),
            importedTransaction(LocalDate.of(2026, 8, 1), -300, description = "August 1"),
            importedTransaction(LocalDate.of(2026, 7, 31), -400, description = "July 31"),
        )

        // When August's transactions are listed
        val result = mvc.get().uri("/api/money-in-out/transactions?month=2026-08").with(localCaller()).exchange()

        // Then its first and last days are listed, and the days either side aren't
        assertThat(result).hasStatus(200)
        val own: List<String> = JsonPath.read(
            result.response.contentAsString,
            "$[?(@.account.id == ${account.id})].description",
        )
        assertThat(own).containsExactly("August 31", "August 1")
    }

    @Test
    fun `a day that isn't a date is refused, naming the parameter and the form it takes`() {
        // Given a client day that isn't a date
        // When the summary is asked for with it
        val result = mvc.get().uri("/api/money-in-out?today=2026-13-01").with(localCaller()).exchange()

        // Then it is refused, saying what was wrong
        assertThat(result).hasStatus(400)
        assertThat(result).bodyJson().isLenientlyEqualTo(
            """{"detail":"today must be a date as yyyy-MM-dd, not '2026-13-01'"}""",
        )
    }

    @Test
    fun `a day whose year has more than four digits is refused, since yyyy can't hold it`() {
        // Given a client day that parses as a date, but far before year 1
        // When the summary is asked for with it
        val result = mvc.get().uri("/api/money-in-out?today=-999999999-01-01").with(localCaller()).exchange()

        // Then it is refused, saying what was wrong
        assertThat(result).hasStatus(400)
        assertThat(result).bodyJson().isLenientlyEqualTo(
            """{"detail":"today must be a date as yyyy-MM-dd, not '-999999999-01-01'"}""",
        )
    }

    @Test
    fun `a month that isn't a month is refused, naming the parameter and the form it takes`() {
        // Given a month that isn't one
        // When its transactions are asked for
        val result = mvc.get().uri("/api/money-in-out/transactions?month=2026-13").with(localCaller()).exchange()

        // Then it is refused, saying what was wrong
        assertThat(result).hasStatus(400)
        assertThat(result).bodyJson().isLenientlyEqualTo(
            """{"detail":"month must be a month as yyyy-MM, not '2026-13'"}""",
        )
    }

    @Test
    fun `a client day's 12 months run within 0001 to 9999, the years yyyy holds`() {
        // Given the days either side of each end: the first whose 12 months begin in 0001, and the last day yyyy holds
        val statusOf = { today: String ->
            mvc.get().uri("/api/money-in-out?today={today}", today).with(localCaller()).exchange().response.status
        }

        // When the summary is asked for with each
        // Then the days whose 12 months yyyy holds are answered, and the days beyond them refused
        assertThat(listOf("0001-11-30", "0001-12-01", "9999-12-31", "+10000-01-01").map(statusOf))
            .containsExactly(400, 200, 200, 400)
    }

    @Test
    fun `a client day whose 12 months reach back before year 1 is refused, saying why`() {
        // Given a day in year 1 whose 12 months begin in year 0
        // When the summary is asked for with it
        val result = mvc.get().uri("/api/money-in-out?today=0001-03-01").with(localCaller()).exchange()

        // Then it is refused, since none of its months before 0001 could be opened
        assertThat(result).hasStatus(400)
        assertThat(result).bodyJson().isLenientlyEqualTo(
            """{"detail":"today's 12 months must begin in year 0001 or later, not in '0000-04'"}""",
        )
    }

    @Test
    fun `a month's year runs from 0001 to 9999, the years yyyy holds`() {
        // Given the months either side of each end of yyyy
        val statusOf = { month: String ->
            mvc.get().uri("/api/money-in-out/transactions?month={month}", month).with(localCaller()).exchange()
                .response.status
        }

        // When each month's transactions are asked for
        // Then the first and last months yyyy holds are answered, and the months beyond them refused
        assertThat(listOf("0000-12", "0001-01", "9999-12", "+10000-01").map(statusOf))
            .containsExactly(400, 200, 200, 400)
    }

    @Test
    fun `a month whose year has more than four digits is refused, since yyyy can't hold it`() {
        // Given a month that parses, but far beyond year 9999
        // When its transactions are asked for
        val result = mvc.get().uri("/api/money-in-out/transactions?month={month}", "+9999999-01")
            .with(localCaller()).exchange()

        // Then it is refused, saying what was wrong
        assertThat(result).hasStatus(400)
        assertThat(result).bodyJson().isLenientlyEqualTo(
            """{"detail":"month must be a month as yyyy-MM, not '9999999-01'"}""",
        )
    }

    @Test
    fun `a summary without the client's day is refused, since the server never guesses it`() {
        // Given no client day
        // When the summary is asked for
        val result = mvc.get().uri("/api/money-in-out").with(localCaller()).exchange()

        // Then it is refused, naming what is missing
        assertThat(result).hasStatus(400)
        assertThat(result).bodyJson().isLenientlyEqualTo("""{"detail":"today is required, as yyyy-MM-dd"}""")
    }

    @Test
    fun `a month's transactions without the month are refused, naming what is missing`() {
        // Given no month
        // When the month's transactions are asked for
        val result = mvc.get().uri("/api/money-in-out/transactions").with(localCaller()).exchange()

        // Then it is refused, naming the month and its form
        assertThat(result).hasStatus(400)
        assertThat(result).bodyJson().isLenientlyEqualTo("""{"detail":"month is required, as yyyy-MM"}""")
    }

    /** What the 12 months ending with [today] answer at [path]. */
    private fun <T> read(today: String, path: String): T {
        val result = mvc.get().uri("/api/money-in-out?today={today}", today).with(localCaller()).exchange()
        assertThat(result).hasStatus(200)
        assertThat(result).bodyJson().hasPath(path)
        return JsonPath.read(result.response.contentAsString, path)
    }

    private fun summary(today: String): List<Month> =
        read<List<Map<String, Any>>>(today, "$.months").map {
            Month(
                it.getValue("month") as String,
                (it.getValue("moneyInCents") as Number).toLong(),
                (it.getValue("moneyOutCents") as Number).toLong(),
                (it.getValue("netCents") as Number).toLong(),
            )
        }

    private fun totals(today: String): Map<String, Long> =
        read<Map<String, Number>>(today, "$.totals").mapValues { it.value.toLong() }

    private data class Month(val month: String, val moneyIn: Long, val moneyOut: Long, val net: Long) {
        operator fun minus(other: Month) =
            Month(month, moneyIn - other.moneyIn, moneyOut - other.moneyOut, net - other.net)

        fun isChange() = moneyIn != 0L || moneyOut != 0L || net != 0L
    }
}
