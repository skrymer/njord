package io.github.skrymer.njord.accounts.domain

/** Refuses a file sent with no name: the Imports history names each Import's file. */
class FileNameMissing : IllegalArgumentException("An Import needs the file's name")

/** A file to import, as the user picked it, under the name it was sent with. */
class ImportFile(val name: String, val bytes: ByteArray) {
    init {
        if (name.isBlank()) throw FileNameMissing()
    }
}
