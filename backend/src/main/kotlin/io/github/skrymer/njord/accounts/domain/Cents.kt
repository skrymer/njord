package io.github.skrymer.njord.accounts.domain

/** An amount of money in whole cents, signed; never a floating point. */
@JvmInline
value class Cents(val value: Long) {
    operator fun plus(other: Cents) = Cents(value + other.value)

    operator fun minus(other: Cents) = Cents(value - other.value)
}
