package io.github.skrymer.njord.accounts.api

import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.http.ProblemDetail
import org.springframework.util.unit.DataSize
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.multipart.MaxUploadSizeExceededException

/**
 * A file over the size an Import takes, [limit]. The multipart parsing refuses it before any controller
 * is chosen, so ImportController's own handlers never see it.
 */
@RestControllerAdvice
class ImportSizeLimit(@Value("\${spring.servlet.multipart.max-file-size}") private val limit: DataSize) {
    @ExceptionHandler(MaxUploadSizeExceededException::class)
    fun tooLarge(): ProblemDetail =
        ProblemDetail.forStatusAndDetail(
            HttpStatus.CONTENT_TOO_LARGE,
            "The file is larger than the ${limit.toMegabytes()} MB an Import takes",
        )
}
