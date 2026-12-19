package io.github.skrymer.njord.accounts.domain

import java.time.LocalDate

/** One transaction as the Institution reported it: money in positive, money out negative. */
data class ImportedTransaction(val date: LocalDate, val description: String, val amount: Cents, val balance: Cents)
