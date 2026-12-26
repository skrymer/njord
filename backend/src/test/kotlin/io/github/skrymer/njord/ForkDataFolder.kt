package io.github.skrymer.njord

import org.junit.platform.launcher.LauncherSession
import org.junit.platform.launcher.LauncherSessionListener
import java.nio.file.Path

/**
 * Points each of Gradle's test forks at a data folder of its own under the run's, before any test starts, since the
 * build can only name one folder for all of them, in `app.data-dir`. JUnit finds this by its name in
 * `META-INF/services`.
 */
class ForkDataFolder : LauncherSessionListener {
    override fun launcherSessionOpened(session: LauncherSession) {
        val fork = System.getProperty("org.gradle.test.worker") ?: return
        val run = System.getProperty("app.data-dir") ?: return
        System.setProperty("app.data-dir", Path.of(run, "fork-$fork").toString())
    }
}
