import type { Account } from "@/api/generated"
import {
  handleCreateAccount,
  handleListAccounts,
} from "@/api/generated/msw.gen"

/** The baseline user's one Account. */
export const everyday: Account = {
  id: 1,
  name: "Everyday",
  institution: "COMMBANK",
}

/**
 * A backend whose Accounts grow: each created Account is listed after it, with the next id, as the
 * backend lists them in id order. For a test that creates an Account and reads the list again.
 */
export function accountsThatGrow() {
  const accounts: Account[] = [everyday]
  return [
    handleListAccounts(() => Response.json(accounts)),
    handleCreateAccount(async ({ request }) => {
      const account = { id: accounts.length + 1, ...(await request.json()) }
      accounts.push(account)
      return Response.json(account satisfies Account, { status: 201 })
    }),
  ]
}

export const accountHandlers = [
  handleListAccounts({ body: [everyday] }),
  // A created Account comes back as the backend sends it: its name and Institution, with a new id.
  handleCreateAccount(async ({ request }) => {
    const account = await request.json()
    return Response.json({ id: 2, ...account } satisfies Account, {
      status: 201,
    })
  }),
]
