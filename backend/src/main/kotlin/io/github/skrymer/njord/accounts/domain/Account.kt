package io.github.skrymer.njord.accounts.domain

/** A bank or broker the user holds Accounts at; each has one Importer for its files. */
enum class Institution { COMMBANK }

/** One of the user's Accounts, at one Institution. */
data class Account(val id: Long, val name: String, val institution: Institution)
