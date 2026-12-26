package io.github.skrymer.njord

import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.Test
import java.nio.file.Path
import kotlin.test.assertEquals

/** Gradle runs the test classes in several forks, whose clusters would meet in one folder. */
class TestDataFolderTest {
    @Test
    fun `each fork keeps its data in a folder of its own under the run's`() {
        // Given a fork of Gradle's, which numbers each: pitest and an IDE run every test in one process
        val fork = System.getProperty("org.gradle.test.worker")
        assumeTrue(fork != null)

        // When a test reads the folder its data goes in
        val folder = Path.of(System.getProperty("app.data-dir"))

        // Then it is the fork's, in the run's
        assertEquals("fork-$fork", folder.fileName.toString())
        assertEquals("run", folder.parent.fileName.toString().substringBefore('-'))
    }
}
