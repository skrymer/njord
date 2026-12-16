package io.github.skrymer.njord.accounts.domain

/** A bank or broker the user holds Accounts at; each has one Importer for its files. */
enum class Institution { COMMBANK }

/** One of the user's Accounts, at one Institution. */
data class Account(val id: Long, val name: String, val institution: Institution)

/** Refuses an Account id no Account has, a type of its own so no other missing element reads as one. */
class NoSuchAccount(id: Long) : RuntimeException("No Account $id")

/** Refuses a name with nothing but spaces in it: an Account needs a name. */
class AccountNameMissing : IllegalArgumentException("An Account needs a name")

/** [typed] as an Account's name, without the spaces around it, once it holds more than spaces. */
fun accountName(typed: String): String = typed.trim().takeIf { it.isNotEmpty() } ?: throw AccountNameMissing()
