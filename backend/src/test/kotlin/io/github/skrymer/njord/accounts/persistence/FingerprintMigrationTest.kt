package io.github.skrymer.njord.accounts.persistence

import org.assertj.core.api.Assertions.assertThat
import org.flywaydb.core.Flyway
import org.jooq.DSLContext
import org.jooq.SQLDialect
import org.jooq.exception.IntegrityConstraintViolationException
import org.jooq.impl.DSL
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.core.env.Environment
import java.sql.DriverManager
import java.util.UUID

/** V5 on a database that imported files before Fingerprints, when a re-import stored its rows again. */
@SpringBootTest
class FingerprintMigrationTest {
    @Autowired
    lateinit var environment: Environment

    @Test
    fun `rows an earlier Import already brought in are removed, and counted as skipped by the later Import`() =
        onDatabaseBeforeFingerprints { dsl, migrate ->
            // Given two identical coffees in one Import, and an overlapping Import of both and a salary
            dsl.storeAccount("Everyday")
            dsl.importRows(1, "('2026-12-01', 'Coffee', -450, 9550)", "('2026-12-01', 'Coffee', -450, 9100)")
            dsl.importRows(
                1,
                "('2026-12-03', 'Salary', 250000, 259100)",
                "('2026-12-01', 'Coffee', -450, 9100)",
                "('2026-12-01', 'Coffee', -450, 9550)",
            )

            // When the database is migrated
            migrate()

            // Then the first Import keeps both coffees, and the second only the salary
            assertThat(dsl.rows("SELECT import_id, description, occurrence FROM imported_transaction ORDER BY id"))
                .containsExactly("1, Coffee, 2", "1, Coffee, 1", "2, Salary, 1")
            assertThat(dsl.rows("SELECT id, added, skipped FROM import ORDER BY id"))
                .containsExactly("1, 2, 0", "2, 1, 2")
        }

    @Test
    fun `a later purchase identical to an earlier Import's is kept, as a file lists its newest row first`() =
        onDatabaseBeforeFingerprints { dsl, migrate ->
            // Given a coffee in one Import, and a newer Import with a later identical coffee above it
            dsl.storeAccount("Everyday")
            dsl.importRows(1, "('2026-12-01', 'Coffee', -450, 9550)")
            dsl.importRows(1, "('2026-12-01', 'Coffee', -450, 7100)", "('2026-12-01', 'Coffee', -450, 9550)")

            // When the database is migrated
            migrate()

            // Then the second Import keeps the later coffee, with its own balance
            assertThat(dsl.rows("SELECT import_id, balance, occurrence FROM imported_transaction ORDER BY id"))
                .containsExactly("1, 9550, 1", "2, 7100, 2")
        }

    @Test
    fun `the same row in two Accounts stays in both, and neither Import counts it as skipped`() =
        onDatabaseBeforeFingerprints { dsl, migrate ->
            // Given the same coffee imported into two Accounts
            dsl.storeAccount("Everyday")
            dsl.storeAccount("Saver")
            dsl.importRows(1, "('2026-12-01', 'Coffee', -450, 9550)")
            dsl.importRows(2, "('2026-12-01', 'Coffee', -450, 9550)")

            // When the database is migrated
            migrate()

            // Then each Account keeps its coffee
            assertThat(dsl.rows("SELECT account_id, occurrence FROM imported_transaction ORDER BY id"))
                .containsExactly("1, 1", "2, 1")
            assertThat(dsl.rows("SELECT id, added, skipped FROM import ORDER BY id"))
                .containsExactly("1, 1, 0", "2, 1, 0")
        }

    @Test
    fun `an Account can't hold one Fingerprint twice, however the second row is written`() =
        onDatabaseBeforeFingerprints { dsl, migrate ->
            // Given a migrated database whose Account holds a coffee
            dsl.storeAccount("Everyday")
            dsl.importRows(1, "('2026-12-01', 'Coffee', -450, 9550)")
            migrate()

            // When the same coffee is written again, with another balance
            val again = runCatching { dsl.importRows(1, "('2026-12-01', 'Coffee', -450, 9100)") }

            // Then the database refuses it
            assertThat(again.exceptionOrNull()).isInstanceOf(IntegrityConstraintViolationException::class.java)
        }

    @Test
    fun `a description longer than an index entry can hold is still stored`() =
        onDatabaseBeforeFingerprints { dsl, migrate ->
            // Given a migrated database with an Account
            dsl.storeAccount("Everyday")
            migrate()

            // When a row is written whose 32,000 characters hardly compress
            dsl.importRows(
                1,
                "('2026-12-01', (SELECT string_agg(md5(n::text), '') FROM generate_series(1, 1000) n), -450, 9550)",
            )

            // Then the Account holds it whole
            assertThat(dsl.rows("SELECT length(description) FROM imported_transaction")).containsExactly("32000")
        }

    /** Stores an Account named [name]; a database's first has the id 1, its second 2. */
    private fun DSLContext.storeAccount(name: String) {
        execute("INSERT INTO account (name, institution) VALUES ('$name', 'COMMBANK')")
    }

    /** Stores an Import of [rows] (date, description, amount, balance) into [account], as V4's release did. */
    private fun DSLContext.importRows(account: Int, vararg rows: String) {
        execute(
            """
            INSERT INTO import (account_id, file_name, file, imported_at, added, status)
            VALUES ($account, 'made-up.csv', '', now(), ${rows.size}, 'IMPORTED')
            """,
        )
        for (row in rows) {
            execute(
                """
                INSERT INTO imported_transaction (account_id, import_id, date, description, amount, balance)
                SELECT $account, (SELECT max(id) FROM import), date::date, description, amount, balance
                FROM (VALUES $row) AS reported (date, description, amount, balance)
                """,
            )
        }
    }

    /** Each row [query] finds, its values joined by commas. */
    private fun DSLContext.rows(query: String): List<String> = fetch(query).map { it.intoList().joinToString() }

    /** Runs [test] on a database of its own at V4, with the step that migrates it to the newest version. */
    private fun onDatabaseBeforeFingerprints(test: (DSLContext, migrate: () -> Unit) -> Unit) {
        val url = environment.getRequiredProperty("spring.datasource.url")
        val user = environment.getProperty("spring.datasource.username")
        val password = environment.getProperty("spring.datasource.password")
        val database = "fingerprint_migration_${UUID.randomUUID().toString().replace("-", "")}"
        DriverManager.getConnection(url, user, password).use {
            it.createStatement().execute("CREATE DATABASE $database")
        }
        val own = "${url.substringBeforeLast('/')}/$database"
        val flyway = Flyway.configure().dataSource(own, user, password)
        flyway.target("4").load().migrate()
        DriverManager.getConnection(own, user, password).use { connection ->
            test(DSL.using(connection, SQLDialect.POSTGRES)) { flyway.target("latest").load().migrate() }
        }
    }
}
