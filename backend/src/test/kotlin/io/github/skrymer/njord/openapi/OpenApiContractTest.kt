package io.github.skrymer.njord.openapi

import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester
import java.io.File

/**
 * The API's contract: the OpenAPI description the backend serves is the one committed in
 * `openapi.json`, which the frontend generates its client, query helpers and mocks from.
 * `./gradlew updateOpenApi` rewrites the committed file from the backend.
 */
@SpringBootTest
@AutoConfigureMockMvc
class OpenApiContractTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Test
    fun `the committed OpenAPI description is the one the backend serves`() {
        // Given the description committed beside the build
        val committed = File(COMMITTED)

        // When the backend serves its description
        val result = mvc.get().uri("/api/openapi").with(localCaller()).exchange()
        assertThat(result).hasStatusOk()
        val served = result.response.contentAsString.trimEnd() + "\n"
        if (System.getProperty(UPDATE) == "true") committed.writeText(served)

        // Then the two are the same
        assertThat(served)
            .describedAs(
                "The API changed: run ./gradlew updateOpenApi in backend/, commit openapi.json, " +
                    "then regenerate the frontend's client (pnpm generate:api)",
            )
            .isEqualTo(committed.takeIf { it.exists() }?.readText().orEmpty())
    }

    private companion object {
        const val COMMITTED = "openapi.json"
        const val UPDATE = "openapi.update"
    }
}
