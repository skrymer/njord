package io.github.skrymer.njord.openapi

import io.swagger.v3.oas.models.OpenAPI
import io.swagger.v3.oas.models.info.Info
import io.swagger.v3.oas.models.servers.Server
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

/**
 * The OpenAPI description's header, on the tests' classpath with springdoc. Its one server is the page's
 * own origin, never the port this backend happened to bind, so the description is the same on every run
 * and the frontend calls `/api` relative to where it is served.
 */
@Configuration
class OpenApiConfiguration {
    @Bean
    fun openApi(): OpenAPI = OpenAPI()
        .info(Info().title("njord").version("1"))
        .servers(listOf(Server().url("/")))
}
