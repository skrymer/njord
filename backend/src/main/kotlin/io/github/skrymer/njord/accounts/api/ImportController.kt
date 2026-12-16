package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.domain.Import
import io.github.skrymer.njord.accounts.domain.NoSuchAccount
import io.github.skrymer.njord.accounts.service.FileNameMissing
import io.github.skrymer.njord.accounts.service.ImportFile
import io.github.skrymer.njord.accounts.service.Imports
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ProblemDetail
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.multipart.MultipartFile

@RestController
class ImportController(private val imports: Imports) {
    @PostMapping("/api/accounts/{accountId}/imports", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE])
    @ResponseStatus(HttpStatus.CREATED)
    fun importFile(@PathVariable accountId: Long, @RequestParam file: MultipartFile): Import =
        imports.import(accountId, ImportFile(file.originalFilename.orEmpty(), file.bytes))

    @GetMapping("/api/imports")
    fun listImports(): List<Import> = imports.list()

    @ExceptionHandler
    fun fileNameMissing(error: FileNameMissing): ProblemDetail =
        ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, error.message.orEmpty())

    @ExceptionHandler
    fun noSuchAccount(error: NoSuchAccount): ProblemDetail =
        ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, error.message.orEmpty())
}
