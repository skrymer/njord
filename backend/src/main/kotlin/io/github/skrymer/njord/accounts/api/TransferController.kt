package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.domain.Account
import io.github.skrymer.njord.accounts.domain.AccountTransaction
import io.github.skrymer.njord.accounts.domain.AmbiguousTransfers
import io.github.skrymer.njord.accounts.domain.CannotPair
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.domain.NotPaired
import io.github.skrymer.njord.accounts.domain.Transfer
import io.github.skrymer.njord.accounts.service.Transfers
import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.time.LocalDate

/** Where and when money left or arrived in a Transfer njord paired itself. */
data class PairedSideResponse(val account: Account, val date: LocalDate) {
    constructor(side: AccountTransaction) : this(side.account, side.transaction.date)
}

/** A Transfer njord paired itself: its money [out], and [into] another Account. */
data class PairedTransferResponse(val out: PairedSideResponse, val into: PairedSideResponse) {
    constructor(transfer: Transfer) : this(PairedSideResponse(transfer.out), PairedSideResponse(transfer.into))
}

/** The Transfers njord paired itself once the user had paired or rejected a match, as that left them unambiguous. */
data class MatchAnsweredResponse(val thenPaired: List<PairedTransferResponse>) {
    companion object {
        operator fun invoke(paired: Collection<Transfer>) = MatchAnsweredResponse(paired.map(::PairedTransferResponse))
    }
}

/** A transaction the user is to pair, with the ids of those on the group's other side it could be paired with. */
data class UnpairedTransactionResponse(
    val id: Long,
    val date: LocalDate,
    val description: String,
    val account: Account,
    val candidateIds: List<Long>,
) {
    constructor(one: AccountTransaction, group: AmbiguousTransfers) : this(
        one.id,
        one.transaction.date,
        one.transaction.description,
        one.account,
        group.candidatesOf(one).map { it.id },
    )
}

/**
 * Transactions of one amount that could be Transfers in more than one way: money out ([outs]) and in ([intos]), each
 * newest first. The amount is a size, never signed.
 */
data class AmbiguousTransfersResponse(
    val amountCents: Long,
    val outs: List<UnpairedTransactionResponse>,
    val intos: List<UnpairedTransactionResponse>,
) {
    constructor(group: AmbiguousTransfers) : this(
        group.amount.value,
        group.outs.map { UnpairedTransactionResponse(it, group) },
        group.intos.map { UnpairedTransactionResponse(it, group) },
    )
}

@RestController
class TransferController(private val transfers: Transfers) {
    /** What is left for the user to pair, across every Account and all held history: the newest first. */
    @GetMapping("/api/transfers/ambiguous")
    fun ambiguousTransfers(): List<AmbiguousTransfersResponse> = transfers.ambiguous().map(::AmbiguousTransfersResponse)

    /** Pairs the transaction [outId], money out, and [intoId], money in, into a Transfer. */
    @PostMapping("/api/transfers/{outId}/{intoId}")
    fun pairTransfer(@PathVariable outId: Long, @PathVariable intoId: Long): MatchAnsweredResponse =
        MatchAnsweredResponse(transfers.pair(Match(outId, intoId)))

    /** Rejects the match of [outId], money out, and [intoId], money in, as "Not a transfer". */
    @PostMapping("/api/rejected-matches/{outId}/{intoId}")
    fun rejectMatch(@PathVariable outId: Long, @PathVariable intoId: Long): MatchAnsweredResponse =
        MatchAnsweredResponse(transfers.reject(Match(outId, intoId)))

    /** Unpairs the Transfer between the transaction [outId], its money out, and [intoId], its money in. */
    @DeleteMapping("/api/transfers/{outId}/{intoId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun unpairTransfer(@PathVariable outId: Long, @PathVariable intoId: Long) = transfers.unpair(Match(outId, intoId))

    @ExceptionHandler(CannotPair::class, NotPaired::class)
    fun refused(error: RuntimeException): ProblemDetail =
        ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, error.message.orEmpty())
}
