package io.github.skrymer.njord.openapi

import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.condition.EnabledIfSystemProperty
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester
import java.io.File

/**
 * Writes the API's contract, the OpenAPI description the backend serves, to the file the build names
 * (`openapi.json`), which the frontend generates its client, query helpers and mocks from. The check
 * and CI fail when the written file differs from the committed one (skrymer-ai ADR 0040).
 */
@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfSystemProperty(named = "openapi.document", matches = ".+")
class OpenApiDocumentTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Test
    fun `the backend serves its OpenAPI description, written to the file the build names`() {
        // Given the backend's controllers

        // When the backend serves its description
        val result = mvc.get().uri("/api/openapi").with(localCaller()).exchange()

        // Then it is served, and written to the file the build names
        assertThat(result).hasStatusOk()
        File(System.getProperty("openapi.document")).writeText(result.response.contentAsString.trimEnd() + "\n")
    }
}
