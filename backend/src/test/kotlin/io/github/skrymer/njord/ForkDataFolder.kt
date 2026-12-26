package io.github.skrymer.njord

import org.junit.platform.launcher.LauncherSession
import org.junit.platform.launcher.LauncherSessionListener
import java.nio.file.Path

/**
 * Points each of Gradle's test forks at a data folder of its own under the run's, before any test starts, since the
 * build can only name one folder for all of them, in `app.data-dir`. It names the folder in `test.data-dir` too, for a
 * test class whose own `app.data-dir` is a folder under it. JUnit finds this by its name in `META-INF/services`.
 */
class ForkDataFolder : LauncherSessionListener {
    override fun launcherSessionOpened(session: LauncherSession) {
        val run = System.getProperty("app.data-dir") ?: return
        val fork = System.getProperty("org.gradle.test.worker")
        val folder = if (fork == null) run else Path.of(run, "fork-$fork").toString()
        System.setProperty("app.data-dir", folder)
        System.setProperty("test.data-dir", folder)
    }
}
