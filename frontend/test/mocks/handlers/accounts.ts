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

/** A created Account as the backend sends it back: its name and Institution, with the given id. */
async function accountOf(request: Request, id: number) {
  const account: Account = { id, ...(await request.json()) }
  return account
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
      const account = await accountOf(request, accounts.length + 1)
      accounts.push(account)
      return Response.json(account, { status: 201 })
    }),
  ]
}

export const accountHandlers = [
  handleListAccounts({ body: [everyday] }),
  handleCreateAccount(async ({ request }) =>
    Response.json(await accountOf(request, 2), { status: 201 })
  ),
]
