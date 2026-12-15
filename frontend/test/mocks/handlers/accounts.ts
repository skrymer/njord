import { HttpResponse } from "msw"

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
 * A created Account as the backend sends it back: its name and Institution, with the given id. An
 * Institution the backend doesn't know is refused (400), as its enum refuses it, and so is a blank
 * name, in the backend's words.
 */
async function accountOf(request: Request, id: number) {
  const account: Account = { id, ...(await request.json()) }
  if (account.institution !== "COMMBANK") {
    return HttpResponse.json({ message: "Bad request" }, { status: 400 })
  }
  if (!account.name.trim()) {
    return HttpResponse.json(
      { status: 400, detail: "An Account needs a name" },
      { status: 400 }
    )
  }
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
      if (account instanceof Response) return account
      accounts.push(account)
      return Response.json(account, { status: 201 })
    }),
  ]
}

export const accountHandlers = [
  handleListAccounts({ body: [everyday] }),
  handleCreateAccount(async ({ request }) => {
    const account = await accountOf(request, 2)
    return account instanceof Response
      ? account
      : Response.json(account, { status: 201 })
  }),
]
