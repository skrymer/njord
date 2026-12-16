package io.github.skrymer.njord.accounts.domain

import org.junit.jupiter.api.Test
import kotlin.test.assertEquals

/** An Account's name, which every write of an Account takes, so none skips its rule. */
class AccountNameTest {
    @Test
    fun `an Account's name is what was typed, without the spaces around it`() {
        // Given a name typed with spaces around it
        val typed = "  Savings "

        // When it is made an Account's name
        val name = AccountName.of(typed)

        // Then it holds the name alone
        assertEquals("Savings", name.value)
    }
}
