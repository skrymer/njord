package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.domain.NotPaired
import io.github.skrymer.njord.accounts.service.Transfers
import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

@RestController
class TransferController(private val transfers: Transfers) {
    /** Unpairs the Transfer between the transaction [outId], its money out, and [intoId], its money in. */
    @DeleteMapping("/api/transfers/{outId}/{intoId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun unpairTransfer(@PathVariable outId: Long, @PathVariable intoId: Long) = transfers.unpair(Match(outId, intoId))

    @ExceptionHandler
    fun notPaired(error: NotPaired): ProblemDetail =
        ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, error.message.orEmpty())
}
