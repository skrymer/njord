package io.github.skrymer.njord.accounts.domain

import java.time.YearMonth

/** What a month's positive amounts come to across every Account, and its negative ones; each is zero without any. */
data class MonthSums(val month: YearMonth, val positive: Cents, val negative: Cents)
