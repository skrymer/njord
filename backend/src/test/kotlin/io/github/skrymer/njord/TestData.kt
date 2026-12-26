package io.github.skrymer.njord

import java.nio.file.Path

/** The folder [name] of a test's own, in the folder this process keeps its tests' data in, the default an IDE's. */
fun testData(name: String): Path =
    Path.of(System.getProperty("app.data-dir", "build/test-data/default"), name).toAbsolutePath().normalize()
