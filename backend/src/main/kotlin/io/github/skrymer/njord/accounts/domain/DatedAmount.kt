package io.github.skrymer.njord.accounts.domain

import java.time.LocalDate

/** What a sum needs of a stored Imported transaction: its signed amount, and whether it is paired into a Transfer. */
data class DatedAmount(val date: LocalDate, val amount: Cents, val isPaired: Boolean)
