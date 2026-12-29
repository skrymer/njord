package io.github.skrymer.njord.accounts.service

import io.github.skrymer.njord.accounts.domain.ImportFile
import io.github.skrymer.njord.accounts.domain.Match
import io.github.skrymer.njord.accounts.domain.Transfer
import org.junit.jupiter.api.Test
import java.time.Clock
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

/** Imports, without Spring: what it needs before it can import at all. */
class ImportsTest {
    @Test
    fun `Imports won't start without an Importer for every Institution, naming the ones it lacks`() {
        // Given no Importer at all
        val importers = emptyList<Importer>()

        // When Imports is built with them
        val refused = assertFailsWith<IllegalArgumentException> {
            Imports(NO_ACCOUNTS, NO_IMPORTS, Transfers(NO_ACCOUNTS, NO_TRANSFERS), importers, Clock.systemUTC())
        }

        // Then it refuses, naming CommBank
        assertEquals("No Importer for COMMBANK", refused.message)
    }

    private companion object {
        val NO_ACCOUNTS = object : AccountRepository {
            override fun create(
                name: io.github.skrymer.njord.accounts.domain.AccountName,
                institution: io.github.skrymer.njord.accounts.domain.Institution,
            ) =
                error("not used")

            override fun all() = error("not used")

            override fun allLocked() = error("not used")
        }
        val NO_IMPORTS = object : ImportRepository {
            override fun record(
                account: io.github.skrymer.njord.accounts.domain.Account,
                file: ImportFile,
                at: java.time.Instant,
                additions: io.github.skrymer.njord.accounts.domain.Additions,
            ) = error("not used")

            override fun held(accountId: Long) = error("not used")

            override fun newestFirst() = error("not used")

            override fun find(id: Long) = error("not used")

            override fun undo(import: io.github.skrymer.njord.accounts.domain.Import) = error("not used")
        }
        val NO_TRANSFERS = object : TransferRepository {
            override fun unpaired() = error("not used")

            override fun unpairedLike(match: Match) = error("not used")

            override fun unpairedWithOpposite() = error("not used")

            override fun unpairedOf(match: Match) = error("not used")

            override fun pair(transfers: List<Transfer>) = error("not used")

            override fun unpair(match: Match) = error("not used")

            override fun reject(match: Match) = error("not used")

            override fun takeBackRejection(match: Match) = error("not used")

            override fun rejected() = error("not used")
        }
    }
}
