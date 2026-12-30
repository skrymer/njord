import java.net.InetAddress
import java.net.ServerSocket
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.StandardCopyOption
import java.nio.file.attribute.PosixFilePermissions
import java.security.MessageDigest
import java.util.HexFormat
import java.util.concurrent.TimeUnit
import javax.inject.Inject

plugins {
	kotlin("jvm") version "2.4.21"
	kotlin("plugin.spring") version "2.4.21"
	id("org.springframework.boot") version "4.2.0"
	id("io.spring.dependency-management") version "1.1.7"
	id("dev.detekt") version "2.0.0-alpha.7"
	id("dev.monosoul.jooq-docker") version "9.0.13"
}

group = "io.github.skrymer"
version = "0.0.1-SNAPSHOT"

java {
	toolchain {
		languageVersion = JavaLanguageVersion.of(25)
	}
}

repositories {
	mavenCentral()
}

// On the tests' classpaths, springdoc's swagger-annotations 3.0.0 and Spring AI's swagger-annotations-jakarta
// 2.2.38 are one module, io.swagger.v3.oas.annotations, twice. 3.0.0 holds every class and annotation member
// 2.2.38 does, so it serves both there; the app keeps Spring AI's, springdoc being on the tests' classpath alone.
// The two classpaths by name: an exclude on Spring Boot's testAndDevelopmentOnly would reach the app's classpath too.
configurations.matching { it.name in setOf("testCompileClasspath", "testRuntimeClasspath") }.configureEach {
	exclude(group = "io.swagger.core.v3", module = "swagger-annotations-jakarta")
}

dependencies {
	implementation("org.springframework.boot:spring-boot-starter-actuator")
	implementation("org.springframework.boot:spring-boot-starter-flyway")
	implementation("org.springframework.boot:spring-boot-starter-jooq")
	implementation("org.springframework.boot:spring-boot-starter-security")
	implementation("org.springframework.boot:spring-boot-starter-webmvc")
	implementation("org.flywaydb:flyway-database-postgresql")
	implementation("org.jetbrains.kotlin:kotlin-reflect")
	implementation("org.apache.commons:commons-csv:1.14.1")
	implementation("tools.jackson.module:jackson-module-kotlin")
	developmentOnly("org.springframework.boot:spring-boot-devtools")
	runtimeOnly("io.micrometer:micrometer-registry-prometheus")
	runtimeOnly("org.postgresql:postgresql")
	testImplementation("org.springframework.boot:spring-boot-starter-actuator-test")
	testImplementation("org.springframework.boot:spring-boot-starter-flyway-test")
	testImplementation("com.lemonappdev:konsist:0.18.1")
	// The API's OpenAPI description, which the tests serve and write to openapi.json: springdoc is a test
	// dependency, so the app ships none of it.
	testImplementation("org.springdoc:springdoc-openapi-starter-webmvc-api:3.2.1")
	testImplementation("org.springframework.boot:spring-boot-starter-jooq-test")
	testImplementation("org.springframework.boot:spring-boot-starter-security-test")
	testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
	// Draws the backend's modules as C4 diagrams, in ModuleDocumentationTest. The app ships none of it.
	testImplementation("org.springframework.modulith:spring-modulith-starter-test")
	testImplementation("org.jetbrains.kotlin:kotlin-test-junit5")
	testImplementation("org.junit.platform:junit-platform-launcher")
	jooqCodegen("org.jooq:jooq-codegen")
	jooqCodegen("org.flywaydb:flyway-database-postgresql")
	jooqCodegen("org.postgresql:postgresql")
	// MCP beside REST, at /mcp, for AI agents (skrymer-ai ADR 0036).
	implementation("org.springframework.ai:spring-ai-starter-mcp-server-webmvc")
}

kotlin {
	compilerOptions {
		freeCompilerArgs.addAll("-Xjsr305=strict")
	}
}

tasks.withType<Test> {
	useJUnitPlatform()
}

// Whether `test` keeps the latency tests, with -PwithPerformance: set by the sign-off's commands that run a single test,
// which would find none in a latency test's class.
val withPerformance = providers.gradleProperty("withPerformance").map { it != "false" }.getOrElse(false)

// The API's OpenAPI description, which each test run writes to openapi.json from what the tests' backend serves at
// /api/openapi: committed with the change, and the check and CI fail on a difference (skrymer-ai ADR 0040).
tasks.test {
	useJUnitPlatform {
		if (!withPerformance) excludeTags("performance")
	}
	// Most of the suite's time is four classes that each start servers of their own, so more forks than that gain little.
	// A latency test is timed with nothing beside it.
	maxParallelForks = if (withPerformance) 1 else (Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 4)
	systemProperty("openapi.document", "openapi.json")
	outputs.file("openapi.json")
	// The backend's modules' C4 diagrams, so a run redraws them once they are deleted.
	outputs.dir(layout.buildDirectory.dir("spring-modulith-docs"))
}

// The latency targets ADR 0001 records, measured over ten years of made-up data: kept out of the fast suite and pitest,
// whose every mutant would reseed it, and run by check, so `./gradlew build`, `just check` and CI fail on a regression.
val performanceTest by tasks.registering(Test::class) {
	description = "Runs the tests tagged performance, which assert the API's latency targets."
	group = LifecycleBasePlugin.VERIFICATION_GROUP
	testClassesDirs = sourceSets["test"].output.classesDirs
	classpath = sourceSets["test"].runtimeClasspath
	useJUnitPlatform { includeTags("performance") }
	shouldRunAfter(tasks.test)
}

tasks.check {
	dependsOn(performanceTest)
}

// Without the time, build-info.properties changes only with the version, so an unchanged build stays up to date.
springBoot {
	buildInfo {
		excludes.set(setOf("time"))
	}
}

// Spring's dependency management aligns every Kotlin artifact to the build's; detekt runs only on the one it was compiled with.
configurations.matching { it.name == "detekt" }.all {
	resolutionStrategy.eachDependency {
		if (requested.group == "org.jetbrains.kotlin") useVersion("2.4.10")
	}
}

// The PostgreSQL the app keeps its data in, which it starts itself as a child process (skrymer-ai
// ADR 0037): theseus-rs's portable build of the server, downloaded once into Gradle's cache and checked
// against its SHA-256, then cut down in build/postgresql to the server, initdb, pg_dump and pg_restore,
// the modules and libraries they load, and their licences. bootRun, the tests and jOOQ's code
// generation run it from there, and the desktop shell ships the same folder.
val postgresql = layout.buildDirectory.dir("postgresql")

/** What of a theseus-rs build the app keeps, whichever major it is. */
val postgresqlKept = listOf(
	"LICENSE", "COPYRIGHT",
	"bin/postgres", "bin/initdb", "bin/pg_dump", "bin/pg_restore",
	// The server's modules: every extension and encoding conversion it ships.
	"lib/*.so",
	// What the binaries and modules load, found by reading each one's needed libraries; libc's own come from the machine.
	"lib/libcom_err.so.2", "lib/libcrypto.so.3", "lib/libgcc_s.so.1", "lib/libgssapi_krb5.so.2", "lib/libicudata.so.72",
	"lib/libicui18n.so.72", "lib/libicuuc.so.72", "lib/libk5crypto.so.3", "lib/libkeyutils.so.1", "lib/libkrb5.so.3",
	"lib/libkrb5support.so.0", "lib/liblz4.so.1", "lib/liblzma.so.5", "lib/libossp-uuid.so.16", "lib/libpq.so.5",
	"lib/libssl.so.3", "lib/libstdc++.so.6", "lib/libxml2.so.2", "lib/libxslt.so.1", "lib/libz.so.1", "lib/libzstd.so.1",
	"share/**",
	// The Debian copyright files of the packages those libraries come from.
	*listOf(
		"libcom-err2", "libgcc-s1", "libgssapi-krb5-2", "libicu72", "libk5crypto3", "libkeyutils1", "libkrb5-3",
		"libkrb5support0", "liblz4-1", "liblzma5", "libossp-uuid16", "libssl3", "libstdc++6", "libxml2", "libxslt1.1",
		"zlib1g", "libzstd1",
	).map { "dependency-notices/${it}_amd64/**" }.toTypedArray(),
)

// No development files, and no PL/Python: it loads libpython, whose licence isn't the server's.
val postgresqlLeft = listOf("lib/lib*.so", "lib/*plpython*", "share/extension/*plpython*")

val postgresqlBinaries = tasks.register<PostgresqlBinaries>("postgresqlBinaries") {
	description = "Downloads the pinned PostgreSQL and keeps what the app runs in build/postgresql."
	url = "https://github.com/theseus-rs/postgresql-binaries/releases/download/18.7.0/postgresql-18.7.0-x86_64-unknown-linux-gnu.tar.gz"
	sha256 = "53ca01952cb581145e4fb16b6b3b675da345a82879f350707b9f65863a0642f4"
	cache = File(gradle.gradleUserHomeDir, "caches/postgresql-binaries")
	into = postgresql
	kept = postgresqlKept
	left = postgresqlLeft
}

// The major the app shipped before, which the tests make a cluster with and upgrade to the pinned one, as an app
// update does on a user's machine (skrymer-ai ADR 0038), and the desktop shell's end-to-end tests too. Bumping the
// pin to a new major moves the old pin here, so the upgrade from what users run now stays tested.
val postgresqlPrevious = layout.buildDirectory.dir("postgresql-previous")

val previousPostgresqlBinaries = tasks.register<PostgresqlBinaries>("previousPostgresqlBinaries") {
	description = "Downloads the PostgreSQL major the app shipped before into build/postgresql-previous, for the upgrade's tests."
	url = "https://github.com/theseus-rs/postgresql-binaries/releases/download/17.12.0/postgresql-17.12.0-x86_64-unknown-linux-gnu.tar.gz"
	sha256 = "af316b6e42266ec0a153bdc9194e0b1b5f12c9ce4f0b13d9a96dfca77d9aaecc"
	cache = File(gradle.gradleUserHomeDir, "caches/postgresql-binaries")
	into = postgresqlPrevious
	kept = postgresqlKept
	left = postgresqlLeft
}

/**
 * Downloads [url] into [cache] unless it is there already, refusing it unless its SHA-256 is
 * [sha256], unpacks it, and keeps in [into] the files [kept] names but [left]. Symbolic links are
 * copied as the files they name, so the folder ships as plain files.
 */
abstract class PostgresqlBinaries @Inject constructor(private val files: FileSystemOperations) : DefaultTask() {
	@get:Input abstract val url: Property<String>
	@get:Input abstract val sha256: Property<String>
	@get:Input abstract val kept: ListProperty<String>
	@get:Input abstract val left: ListProperty<String>
	@get:Internal abstract val cache: DirectoryProperty
	@get:OutputDirectory abstract val into: DirectoryProperty

	@TaskAction
	fun install() {
		val os = System.getProperty("os.name")
		val arch = System.getProperty("os.arch")
		if (os != "Linux" || arch !in setOf("amd64", "x86_64")) {
			throw GradleException("the app's PostgreSQL is built for x86_64 Linux alone, and this is $os on $arch (skrymer-ai ADR 0037)")
		}
		val archive = cache.file(url.get().substringAfterLast('/')).get().asFile
		if (!archive.exists() || sha256Of(archive) != sha256.get()) download(archive)
		val unpacked = temporaryDir.resolve("unpacked")
		unpacked.deleteRecursively()
		unpacked.mkdirs()
		val tar = ProcessBuilder("tar", "-xzf", archive.path, "-C", unpacked.path, "--strip-components=1").inheritIO().start()
		if (tar.waitFor() != 0) throw GradleException("tar couldn't unpack $archive")
		val staged = temporaryDir.resolve("kept")
		files.sync {
			from(unpacked) {
				include(kept.get())
				exclude(left.get())
			}
			into(staged)
		}
		unpacked.deleteRecursively()
		// Replaced whole, never written over: a server still running from the folder, such as an IDE's test run's,
		// keeps the files it runs, which Linux refuses to write to while they run.
		val target = into.get().asFile
		target.deleteRecursively()
		Files.move(staged.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE)
	}

	private fun download(archive: File) {
		archive.parentFile.mkdirs()
		val part = File("${archive.path}.part")
		val client = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).build()
		val request = HttpRequest.newBuilder(URI(url.get())).build()
		val response = client.send(request, HttpResponse.BodyHandlers.ofFile(part.toPath()))
		if (response.statusCode() != 200) throw GradleException("${url.get()} answered ${response.statusCode()}")
		val actual = sha256Of(part)
		if (actual != sha256.get()) {
			part.delete()
			throw GradleException("${url.get()} has the SHA-256 $actual, not the pinned ${sha256.get()}: it was not used")
		}
		Files.move(part.toPath(), archive.toPath(), StandardCopyOption.REPLACE_EXISTING)
	}

	private fun sha256Of(file: File): String {
		val digest = MessageDigest.getInstance("SHA-256")
		file.inputStream().use { input ->
			val buffer = ByteArray(1 shl 16)
			while (true) {
				val read = input.read(buffer)
				if (read < 0) break
				digest.update(buffer, 0, read)
			}
		}
		return HexFormat.of().formatHex(digest.digest())
	}
}

// jOOQ's Kotlin is generated from the versioned migrations, which Flyway applies to a throwaway PostgreSQL
// cluster under build/, started from the same binaries with no container, into src/generated/jooq, which is
// committed: run generateJooqClasses after a migration and commit what changes. CI regenerates it and fails
// on a difference (skrymer-ai ADR 0030).
val jooqSources = layout.projectDirectory.dir("src/generated/jooq")
val codegenPostgresql = gradle.sharedServices.registerIfAbsent("codegenPostgresql", CodegenPostgresql::class) {
	parameters.binaries = postgresql
	parameters.cluster = layout.buildDirectory.dir("jooq/postgresql")
}

jooq {
	// The plugin's connection is PostgreSQL's by default: its postgres database, user and password. The port is
	// the one the server binds, given as the task runs.
	withoutContainer {
		db {
			host = "127.0.0.1"
		}
	}
}

tasks.generateJooqClasses {
	dependsOn(postgresqlBinaries)
	usesService(codegenPostgresql)
	schemas.set(listOf("public"))
	// Its tables are generated in the default schema, so the SQL names none, and runs on whatever database the app connects to.
	outputSchemaToDefault.add("public")
	basePackageName.set("io.github.skrymer.njord.jooq")
	migrationLocations.setFromFilesystem("src/main/resources/db/migration")
	outputDirectory.set(jooqSources)
	// No source set takes the output, so compiling never runs the task.
	targetSourceSet.set("none")
	usingJavaConfig {
		withName("org.jooq.codegen.KotlinGenerator")
		generate.withKotlinNotNullRecordAttributes(true)
	}
	// jOOQ's configuration hash covers the checkout's absolute paths and the codegen server's port, picked anew each
	// run: each run drops it, so the classes change only with the migrations (skrymer-ai ADR 0030). The hash stays
	// on, since jOOQ records the schema version only beside it.
	val generated = jooqSources.asFile
	doLast {
		val hash = Regex(""",\n[ \t]*"configuration hash:[^"]*"(?=[,\n])""")
		generated.walk().filter { it.isFile && it.extension == "kt" }.forEach { file ->
			val text = file.readText()
			val stable = text.replace(hash, "")
			// A layout the pattern misses would bring the hash back silently, so it fails here instead.
			if ("\"configuration hash:" in stable) throw GradleException("jOOQ's configuration hash is still in $file")
			if (stable != text) file.writeText(stable)
		}
	}
	val server = codegenPostgresql
	doFirst {
		val port = server.get().start()
		withoutContainer {
			db {
				host = "127.0.0.1"
				this.port = port
			}
		}
	}
}

/**
 * The throwaway PostgreSQL jOOQ's code generation connects to: a fresh cluster under build/ on a free
 * loopback port, picked as it starts and picked again if something takes it first, trusting its
 * connections, with no data worth an fsync, stopped when the build ends, whether the generation passed
 * or not.
 */
abstract class CodegenPostgresql : BuildService<CodegenPostgresql.Parameters>, AutoCloseable {
	interface Parameters : BuildServiceParameters {
		val binaries: DirectoryProperty
		val cluster: DirectoryProperty
	}

	private var server: Process? = null
	private var port = 0

	/** Starts the server unless it runs, and returns the port it listens on. */
	@Synchronized
	fun start(): Int {
		if (server?.isAlive == true) return port
		val bin = parameters.binaries.get().asFile.resolve("bin")
		val cluster = parameters.cluster.get().asFile
		val running = serversUnder(cluster)
		running.firstOrNull(::isLiveRun)?.let {
			throw GradleException("another build's code generation runs PostgreSQL (pid ${it.pid()}) on $cluster: let it finish")
		}
		running.forEach(::stop)
		cluster.deleteRecursively()
		cluster.parentFile.mkdirs()
		val initdb = ProcessBuilder(
			bin.resolve("initdb").path, "-D", cluster.path, "--username=postgres", "--auth=trust", "--encoding=UTF8",
			"--locale=C", "--locale-provider=builtin", "--builtin-locale=C.UTF-8", "--no-instructions",
		).redirectErrorStream(true).start()
		val said = initdb.inputStream.bufferedReader().readText()
		if (initdb.waitFor() != 0) throw GradleException("initdb failed:\n$said")
		val log = cluster.resolveSibling("postgresql.log")
		repeat(PORT_ATTEMPTS) {
			val free = ServerSocket(0, 1, InetAddress.getLoopbackAddress()).use { it.localPort }
			val process = ProcessBuilder(
				bin.resolve("postgres").path, "-D", cluster.path, "-p", free.toString(),
				"-c", "listen_addresses=127.0.0.1", "-c", "unix_socket_directories=", "-c", "fsync=off",
			).redirectErrorStream(true).redirectOutput(log).start()
			server = process
			val lock = cluster.resolve("postmaster.pid")
			val deadline = System.nanoTime() + TimeUnit.MINUTES.toNanos(1)
			while (lock.readLinesOrEmpty().getOrNull(7)?.trim() != "ready") {
				if (!process.isAlive && PORT_TAKEN in log.readText()) break
				if (!process.isAlive || System.nanoTime() > deadline) {
					throw GradleException("the code generation's PostgreSQL didn't start: see $log")
				}
				Thread.sleep(20)
			}
			if (process.isAlive) {
				port = free
				return port
			}
		}
		throw GradleException("the code generation's PostgreSQL found each of the $PORT_ATTEMPTS ports it tried taken: see $log")
	}

	override fun close() {
		server?.let { stop(it.toHandle()) }
	}

	companion object {
		/** What a server logs when its port is taken, and how many ports it tries. */
		private const val PORT_TAKEN = "Address already in use"
		private const val PORT_ATTEMPTS = 3

		/**
		 * The servers running on clusters under [root], from each postmaster.pid naming a live postgres on
		 * its folder: the pid may since have gone to another program, or another PostgreSQL.
		 */
		fun serversUnder(root: File): List<ProcessHandle> =
			root.walkTopDown().filter { it.name == "postmaster.pid" }.mapNotNull { lock ->
				val folder = lock.parentFile.absolutePath
				lock.readLinesOrEmpty().firstOrNull()?.trim()?.toLongOrNull()?.let { ProcessHandle.of(it).orElse(null) }
					// One run from binaries since replaced, as postgresqlBinaries replaces them, reads "… (deleted)" in /proc.
					?.takeIf { it.isAlive && it.info().command().orElse("").removeSuffix(" (deleted)").endsWith("/postgres") }
					?.takeIf { server -> server.info().arguments().map { folder in it }.orElse(false) }
			}.toList()

		/** Whether [server]'s parent is a running Java: a live test run's, the IDE's or another build's, never to be stopped. */
		fun isLiveRun(server: ProcessHandle) =
			server.parent().filter { it.isAlive }.flatMap { it.info().command() }.map { it.endsWith("/java") }.orElse(false)

		/** A fast shutdown, SIGINT, which Java's destroy can't send, then a kill after half a minute. */
		fun stop(process: ProcessHandle) {
			if (!process.isAlive) return
			ProcessBuilder("kill", "-INT", process.pid().toString()).start().waitFor()
			runCatching { process.onExit().get(30, TimeUnit.SECONDS) }.onFailure { process.destroyForcibly() }
		}

		private fun File.readLinesOrEmpty() = runCatching { readLines() }.getOrDefault(emptyList())
	}
}

// bootRun runs the app's PostgreSQL from build/postgresql, named in APP_POSTGRES_BINARIES as the desktop shell names the one it ships.
tasks.bootRun {
	dependsOn(postgresqlBinaries)
	environment("APP_POSTGRES_BINARIES", postgresql.get().asFile.absolutePath)
}

// Tests run on the same binaries, never the app's data or a container, the upgrade's on the previous major's too:
// each run of a test task on clusters in a folder of its own, named in app.data-dir, and each of its forks in one of
// its own there, which the tests' ForkDataFolder names.
val testDataOnDisk = layout.buildDirectory.dir("test-data").get().asFile
val testDataInMemory = File("/dev/shm/njord-test-data-${System.getProperty("user.name")}")
val testRun = "run-${ProcessHandle.current().pid()}-${System.currentTimeMillis()}"

/** Whether the folder in memory, where every user may write, is this user's own, not one another user put there. */
fun ownsTestDataInMemory() = testDataInMemory.toPath().let {
	Files.isDirectory(it, LinkOption.NOFOLLOW_LINKS) &&
		Files.getOwner(it, LinkOption.NOFOLLOW_LINKS).name == System.getProperty("user.name")
}

fun testDataFolders() = listOfNotNull(testDataOnDisk, testDataInMemory.takeIf { ownsTestDataInMemory() })
	.flatMap { it.listFiles().orEmpty().toList() }

/**
 * Deletes [folder], a run's data, once any server a killed run left there is stopped, unless a live run uses it: one
 * whose server's parent is a running Java, such as the IDE's.
 */
fun deleteTestData(folder: File) {
	val servers = CodegenPostgresql.serversUnder(folder)
	if (servers.any(CodegenPostgresql::isLiveRun)) return
	servers.forEach(CodegenPostgresql::stop)
	runCatching { delete(folder) }.onFailure { logger.warn("$folder is left for the next run to delete: ${it.message}") }
}

/**
 * Deletes what killed builds left: a run whose build's Gradle, the process its name starts with, is gone or is this
 * one, and any other folder older than a minute, since the server of a younger one may not have started yet.
 */
fun deleteAbandonedTestData() {
	val settled = System.currentTimeMillis() - TimeUnit.MINUTES.toMillis(1)
	val gradle = ProcessHandle.current().pid()
	testDataFolders().filterNot { it.name.startsWith(testRun) }.filter { folder ->
		val builtBy = Regex("run-(\\d+)-").find(folder.name)?.groupValues?.get(1)?.toLong()
		if (builtBy == null) folder.lastModified() < settled
		else builtBy == gradle || ProcessHandle.of(builtBy).isEmpty
	}.forEach(::deleteTestData)
}

/**
 * Whether the fast suite's data can go in memory: some 2 GB at its most, it fits with room to spare for all else that
 * runs, the servers' binaries copied there may run, and the folder is this user's, which no other may write in.
 */
fun canUseMemory(): Boolean {
	val needed = 4L shl 30
	if (File("/dev/shm").usableSpace < needed) return false
	val mount = File("/proc/mounts").readLines().map { it.split(' ') }.lastOrNull { it[1] == "/dev/shm" } ?: return false
	if ("noexec" in mount[3].split(',')) return false
	testDataInMemory.mkdir()
	if (!ownsTestDataInMemory()) return false
	Files.setPosixFilePermissions(testDataInMemory.toPath(), PosixFilePermissions.fromString("rwx------"))
	val available = File("/proc/meminfo").readLines().first { it.startsWith("MemAvailable:") }
	return available.filter(Char::isDigit).toLong() * 1024 >= needed
}

// Deletes the data of this build's test runs, also when a test failed.
val deleteTestRuns by tasks.registering {
	doLast { testDataFolders().filter { it.name.startsWith(testRun) }.forEach(::deleteTestData) }
}

// The folder in memory is outside build/, which is all that clean deletes.
tasks.clean { doLast { deleteAbandonedTestData() } }

tasks.withType<Test>().configureEach {
	dependsOn(postgresqlBinaries, previousPostgresqlBinaries)
	finalizedBy(deleteTestRuns)
	environment("APP_POSTGRES_BINARIES", postgresql.get().asFile.absolutePath)
	environment("APP_POSTGRES_PREVIOUS_BINARIES", postgresqlPrevious.get().asFile.absolutePath)
	doFirst {
		deleteAbandonedTestData()
		// The fast suite's forks would wait on one another's flushes to the disk, and take as long together as one after
		// another. The latency targets are measured on the disk, where the app's data is.
		val inMemory = name == "test" && !withPerformance && canUseMemory()
		val run = (if (inMemory) testDataInMemory else testDataOnDisk).resolve("$testRun-$name").also { it.mkdirs() }
		logger.info("The tests' data is in $run")
		systemProperty("app.data-dir", run.absolutePath)
	}
}

kotlin {
	sourceSets.main {
		kotlin.srcDir(jooqSources)
	}
}

// detekt checks the code written by hand: every detekt task leaves the generated directory out.
tasks.matching { it.name.startsWith("detekt") }.withType<SourceTask>().configureEach {
	exclude { it.file.startsWith(jooqSources.asFile) }
}

// The jar the desktop app ships has no dev profile: its fixed tokens stay in dev (skrymer-ai ADR 0034).
tasks.bootJar {
	exclude("**/application-dev.*", "dev/db/migration/**")
}

dependencyManagement {
	imports {
		mavenBom("org.springframework.ai:spring-ai-bom:2.1.0")
		mavenBom("org.springframework.modulith:spring-modulith-bom:2.2.0")
	}
}

// Mutation testing, scoped by core:mutation-test to the classes a branch changed (-PmutationTargets). A JavaExec
// against pitest's own CLI, since its Gradle plugin lags Gradle. Its minions run the tests on the same binaries, on a
// cluster folder of their own, one at a time, so no two share a database.
val pitest: Configuration by configurations.creating
dependencies {
	pitest("org.pitest:pitest-command-line:1.30.2")
	pitest("org.pitest:pitest-junit5-plugin:1.2.3")
}

tasks.register<JavaExec>("mutationTest") {
	group = "verification"
	dependsOn("testClasses", postgresqlBinaries, previousPostgresqlBinaries)
	classpath = pitest
	mainClass.set("org.pitest.mutationtest.commandline.MutationCoverageReport")
	environment("APP_POSTGRES_BINARIES", postgresql.get().asFile.absolutePath)
	environment("APP_POSTGRES_PREVIOUS_BINARIES", postgresqlPrevious.get().asFile.absolutePath)
	val reportDir = layout.buildDirectory.dir("reports/pitest").get().asFile
	val dataDir = layout.buildDirectory.dir("test-data/mutation-${System.currentTimeMillis()}").get().asFile
	args(
		"--reportDir", reportDir.absolutePath,
		"--targetClasses", providers.gradleProperty("mutationTargets").getOrElse("io.github.skrymer.njord.*"),
		"--targetTests", "io.github.skrymer.njord.*",
		"--excludedGroups", "e2e,performance",
		"--excludedClasses", "io.github.skrymer.njord.*\$\$inlined\$*,io.github.skrymer.njord.jooq.*",
		"--avoidCallsTo",
		"kotlin.jvm.internal.Intrinsics,java.util.logging,org.apache.log4j,org.slf4j,org.apache.commons.logging",
		"--sourceDirs", file("src/main/kotlin").absolutePath,
		"--classPath", sourceSets["test"].runtimeClasspath.joinToString(","),
		"--mutableCodePaths", layout.buildDirectory.dir("classes/kotlin/main").get().asFile.absolutePath,
		"--outputFormats", "HTML,XML",
		"--timestampedReports", "false",
		"--threads", "1",
		"--jvmArgs", "-Xmx1g,-Dapp.data-dir=${dataDir.absolutePath}",
	)
	if (providers.gradleProperty("mutationFullMatrix").isPresent) args("--fullMutationMatrix", "true")
	maxHeapSize = "1g"
	doFirst { dataDir.mkdirs() }
}
