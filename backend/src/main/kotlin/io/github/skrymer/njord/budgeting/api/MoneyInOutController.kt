package io.github.skrymer.njord.budgeting.api

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.TransferSide
import io.github.skrymer.njord.budgeting.domain.MoneyInOutSummary
import io.github.skrymer.njord.budgeting.domain.MonthInOut
import io.github.skrymer.njord.budgeting.domain.MonthTransaction
import io.github.skrymer.njord.budgeting.domain.TotalInOut
import io.github.skrymer.njord.budgeting.service.MoneyInOutService
import org.springframework.format.annotation.DateTimeFormat
import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.web.bind.MissingServletRequestParameterException
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException
import java.time.LocalDate
import java.time.YearMonth

/** A month's Money in, Money out and Net, in cents; the month as `yyyy-MM`. */
data class MonthInOutResponse(val month: String, val moneyInCents: Long, val moneyOutCents: Long, val netCents: Long) {
    constructor(month: MonthInOut) : this(
        month.month.toString(),
        month.moneyIn.value,
        month.moneyOut.value,
        month.net.value,
    )
}

/** The Money in, Money out and Net of all the summary's months together, in cents. */
data class TotalInOutResponse(val moneyInCents: Long, val moneyOutCents: Long, val netCents: Long) {
    constructor(total: TotalInOut) : this(total.moneyIn.value, total.moneyOut.value, total.net.value)
}

/** The months, oldest first, and their totals. */
data class MoneyInOutResponse(val months: List<MonthInOutResponse>, val totals: TotalInOutResponse) {
    constructor(summary: MoneyInOutSummary) : this(
        summary.months.map(::MonthInOutResponse),
        TotalInOutResponse(summary.totals),
    )
}

@RestController
@RequestMapping("/api/money-in-out")
class MoneyInOutController(private val moneyInOut: MoneyInOutService) {
    /** The 12 months ending with the client's [today], which it sends as its own local date. */
    @GetMapping
    fun moneyInOut(
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) today: LocalDate,
    ): MoneyInOutResponse {
        if (today.year !in YEARS) throw OutsideForm("today must be a date as $DATE, not '$today'")
        val summary = moneyInOut.endingWith(today)
        // Each month the summary hands out can be asked for in turn, so none may fall before 0001.
        val first = summary.months.first().month
        if (first.year !in YEARS) {
            throw OutsideForm("today's ${summary.months.size} months must begin in year 0001 or later, not in '$first'")
        }
        return MoneyInOutResponse(summary)
    }

    /** Every Account's transactions in [month], sent as `yyyy-MM`. */
    @GetMapping("/transactions")
    fun monthTransactions(@RequestParam month: YearMonth): List<MonthTransactionResponse> {
        if (month.year !in YEARS) throw OutsideForm("month must be a month as $MONTH, not '$month'")
        return moneyInOut.transactionsIn(month).map(::MonthTransactionResponse)
    }

    /** Refuses a `today` or `month` that doesn't parse, naming the form it takes. */
    @ExceptionHandler
    fun unreadable(error: MethodArgumentTypeMismatchException): ProblemDetail {
        val form = if (isMonth(error.requiredType)) "a month as $MONTH" else "a date as $DATE"
        val detail = "${error.name} must be $form, not '${error.value}'"
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, detail)
    }

    /** Refuses a request without its `today` or `month`: the server never supplies the client's day. */
    @ExceptionHandler
    fun missing(error: MissingServletRequestParameterException): ProblemDetail {
        val form = if (isMonth(error.methodParameter?.parameterType)) MONTH else DATE
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "${error.parameterName} is required, as $form")
    }

    /** Refuses a `today` or `month` that parses but whose year `yyyy` can't hold. */
    @ExceptionHandler
    fun outsideForm(error: OutsideForm): ProblemDetail =
        ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, error.message)

    private fun isMonth(type: Class<*>?) = type == YearMonth::class.java

    /** A parameter that parsed but is outside the form it is sent in. */
    class OutsideForm(override val message: String) : RuntimeException(message)

    private companion object {
        const val DATE = "yyyy-MM-dd"
        const val MONTH = "yyyy-MM"
        val YEARS = 1..9999
    }
}

/**
 * The other side of the paired Transfer a transaction is in, or of a match the user rejected; it can be in another
 * month. Its amount is signed.
 */
data class TransferResponse(
    val id: Long,
    val date: LocalDate,
    val description: String,
    val account: Account,
    val amountCents: Long,
) {
    constructor(other: TransferSide) : this(
        other.id,
        other.transaction.date,
        other.transaction.description,
        other.account,
        other.transaction.amount.value,
    )
}

/**
 * One of a month's transactions: its amount is signed, and one paired into a [transfer] is in no total. Its
 * [rejectedMatches] are those the user can still take back.
 */
data class MonthTransactionResponse(
    val id: Long,
    val date: LocalDate,
    val description: String,
    val account: Account,
    val amountCents: Long,
    val category: String,
    val transfer: TransferResponse?,
    val rejectedMatches: List<TransferResponse>,
) {
    constructor(month: MonthTransaction) : this(
        month.transaction.id,
        month.transaction.transaction.date,
        month.transaction.transaction.description,
        month.transaction.account,
        month.transaction.transaction.amount.value,
        month.category.name,
        month.transaction.transferWith?.let(::TransferResponse),
        month.rejectedMatches.map(::TransferResponse),
    )
}
