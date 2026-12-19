package io.github.skrymer.njord.accounts.api

import io.github.skrymer.njord.accounts.nextAccountName
import io.github.skrymer.njord.localapi.localCaller
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.assertj.MockMvcTester

/** The Accounts endpoints, `/api/accounts`, which the import dialog and the sidebar call. */
@SpringBootTest
@AutoConfigureMockMvc
class AccountControllerTest {
    @Autowired
    lateinit var mvc: MockMvcTester

    @Test
    fun `an Account the user creates is listed with its Institution`() {
        // Given a name no other Account has
        val name = nextAccountName()

        // When the user creates an Account at CommBank with it
        val created = mvc.post().uri("/api/accounts").with(localCaller())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"name":"$name","institution":"COMMBANK"}""")
            .exchange()

        // Then it is created, and the Accounts list holds it
        assertThat(created).hasStatus(201)
        assertThat(created).bodyJson().isLenientlyEqualTo("""{"name":"$name","institution":"COMMBANK"}""")
        val listed = mvc.get().uri("/api/accounts").with(localCaller()).exchange()
        assertThat(listed).hasStatusOk()
        assertThat(listed).bodyJson().extractingPath("$[?(@.name == '$name')].institution")
            .isEqualTo(listOf("COMMBANK"))
    }

    @Test
    fun `an Account is created under its name without the spaces around it`() {
        // Given a name typed with spaces around it
        val name = nextAccountName("Savings")

        // When the user creates an Account with it
        val created = mvc.post().uri("/api/accounts").with(localCaller())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"name":"  $name  ","institution":"COMMBANK"}""")
            .exchange()

        // Then it is created under the name alone
        assertThat(created).hasStatus(201)
        assertThat(created).bodyJson().extractingPath("$.name").isEqualTo(name)
    }

    @Test
    fun `an Account with a blank name is refused, saying it needs a name`() {
        // Given a name of spaces alone

        // When the user creates an Account with it
        val created = mvc.post().uri("/api/accounts").with(localCaller())
            .contentType(MediaType.APPLICATION_JSON)
            .content("""{"name":"   ","institution":"COMMBANK"}""")
            .exchange()

        // Then it is refused as a bad request, saying why
        assertThat(created).hasStatus(400)
        assertThat(created).bodyJson().extractingPath("$.detail").isEqualTo("An Account needs a name")
    }
}
