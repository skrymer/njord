package io.github.skrymer.njord.accounts.domain

import org.junit.jupiter.api.Test
import java.time.Instant
import kotlin.test.assertFailsWith

/** An Import, whose status and reason are kept in step: a reason exactly when it was refused or flagged. */
class ImportTest {
    @Test
    fun `a Refused import without a reason can't be made`() {
        // Given a refused status and no reason
        // When an Import is made of them
        // Then it is refused as an illegal Import
        assertFailsWith<IllegalArgumentException> { anImport(ImportStatus.REFUSED, reason = null) }
    }

    @Test
    fun `a Flagged import without a reason can't be made`() {
        // Given a flagged status and no reason
        // When an Import is made of them
        // Then it is refused as an illegal Import
        assertFailsWith<IllegalArgumentException> { anImport(ImportStatus.FLAGGED, reason = null) }
    }

    @Test
    fun `an imported Import with a reason can't be made`() {
        // Given an imported status and a reason
        // When an Import is made of them
        // Then it is refused as an illegal Import
        assertFailsWith<IllegalArgumentException> { anImport(ImportStatus.IMPORTED, reason = "Row 2: …") }
    }

    private fun anImport(status: ImportStatus, reason: String?) = Import(
        id = 1,
        importedAt = Instant.parse("2026-12-10T09:30:00Z"),
        fileName = "statement.csv",
        account = Account(1, "Everyday", Institution.COMMBANK),
        added = 0,
        skipped = 0,
        status = status,
        reason = reason,
    )
}
