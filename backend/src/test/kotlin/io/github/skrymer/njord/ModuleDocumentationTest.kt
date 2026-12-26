package io.github.skrymer.njord

import org.junit.jupiter.api.Test
import org.springframework.modulith.core.ApplicationModules
import org.springframework.modulith.docs.Documenter
import org.springframework.modulith.docs.Documenter.DiagramOptions
import org.springframework.modulith.docs.Documenter.DiagramOptions.ElementsWithoutRelationships
import java.nio.file.Path
import kotlin.io.path.listDirectoryEntries
import kotlin.io.path.name
import kotlin.io.path.readText
import kotlin.test.assertEquals

/**
 * Documents the backend's modules with Spring Modulith: a C4 component diagram of them all, and one
 * per module with those it depends on, in PlantUML under build/spring-modulith-docs. It holds the
 * modules to no rule, since the architecture test does that.
 */
class ModuleDocumentationTest {
    @Test
    fun `draws every module in the diagram of them all and in one of its own`() {
        // Given the backend's modules
        val modules = ApplicationModules.of(Application::class.java)

        // When the diagrams are written
        Documenter(modules).writeModulesAsPlantUml(EVERY_MODULE).writeIndividualModulesAsPlantUml()

        // Then the one of them all names each module, one with no dependency either way included
        val folder = Path.of("build/spring-modulith-docs")
        val drawn = COMPONENT.findAll(folder.resolve("components.puml").readText()).map { it.groupValues[1] }
        assertEquals(modules.map { it.displayName }.toSet(), drawn.toSet())

        // And each module has a file of its own
        val files = folder.listDirectoryEntries("module-*.puml").map { it.name }
        assertEquals(modules.map { "module-${it.identifier}.puml" }.toSet(), files.toSet())
    }

    private companion object {
        /** By default, Modulith leaves a module with no dependency either way out of the diagram of them all. */
        val EVERY_MODULE: DiagramOptions =
            DiagramOptions.defaults().withElementsWithoutRelationships(ElementsWithoutRelationships.VISIBLE)

        /** A module's box in a diagram, and the name it shows. */
        val COMPONENT = Regex("""Component\([^,]+, "([^"]+)"""")
    }
}
