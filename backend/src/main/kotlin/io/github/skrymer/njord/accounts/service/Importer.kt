package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.ImportedTransaction
import io.github.skrymer.njord.accounts.domain.Institution

/** The port an Institution's Importer fills: reads its file format into Imported transactions. */
interface Importer {
    val institution: Institution

    fun read(file: ByteArray): List<ImportedTransaction>
}
