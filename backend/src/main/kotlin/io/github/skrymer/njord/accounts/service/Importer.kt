package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.Institution
import io.github.skrymer.njord.accounts.domain.Reading

/** The port an Institution's Importer fills: reads its file format into Imported transactions, or refuses the file. */
interface Importer {
    val institution: Institution

    fun read(file: ByteArray): Reading
}
