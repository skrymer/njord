import { HttpResponse } from "msw"

import type {
  Import,
  MoneyInOutResponse,
  MonthInOutResponse,
  MonthTransactionResponse,
  TotalInOutResponse,
} from "@/api/generated"
import {
  handleMoneyInOut,
  handleMonthTransactions,
  handleUnpairTransfer,
} from "@/api/generated/msw.gen"

import { problem } from "../responses"
import { everyday } from "./accounts"
import { firstImport, importsThatGrow, importsThatUndo } from "./imports"

/** A second Account, so a month's transactions span more than one. */
const saver = {
  id: 2,
  name: "Saver",
  institution: "COMMBANK",
} as const

export function transaction(
  id: number,
  date: string,
  description: string,
  amountCents: number,
  account: MonthTransactionResponse["account"] = everyday
): MonthTransactionResponse {
  return {
    id,
    date,
    description,
    account,
    amountCents,
    category: "Uncategorised",
    transfer: null,
  }
}

/** The two sides of a paired Transfer of 1,500.00 from Everyday to [into], as December lists them. */
export function pairedTransfer(
  into: MonthTransactionResponse["account"] = saver
): MonthTransactionResponse[] {
  return pairOf(
    transaction(22, "2026-12-08", "Transfer to xx4021 NetBank", -150_000),
    transaction(21, "2026-12-08", "Transfer from xx1187", 150_000, into)
  )
}

/** [out] and [into] paired into a Transfer, each carrying the other as the backend sends it. */
export function pairOf(
  out: MonthTransactionResponse,
  into: MonthTransactionResponse
): MonthTransactionResponse[] {
  const side = ({
    id,
    date,
    description,
    account,
    amountCents,
  }: MonthTransactionResponse) => ({
    id,
    date,
    description,
    account,
    amountCents,
  })
  return [
    { ...out, transfer: side(into) },
    { ...into, transfer: side(out) },
  ]
}

/** The baseline user's transactions by month, newest first as the backend lists them. */
const transactionsByMonth: Record<string, MonthTransactionResponse[]> = {
  "2026-12": [
    transaction(14, "2026-12-09", "Rent", -45_000, saver),
    transaction(13, "2026-12-05", "Refund Acme", 2_000),
    transaction(12, "2026-12-03", "Groceries", -12_345),
    transaction(11, "2026-12-01", "Salary Acme Pty", 500_000),
  ],
  "2026-11": [transaction(10, "2026-11-30", "Fuel", -8_000)],
}

/** The baseline's totals for the months it has transactions in; every other month is zero. */
const totalsByMonth: Record<string, TotalInOutResponse> = {
  "2026-12": {
    moneyInCents: 502_000,
    moneyOutCents: -57_345,
    netCents: 444_655,
  },
  "2026-11": { moneyInCents: 0, moneyOutCents: -8_000, netCents: -8_000 },
}

const zero = { moneyInCents: 0, moneyOutCents: 0, netCents: 0 }

/** The 12 months, as `yyyy-MM`, ending with [today]'s, oldest first, as the backend takes them. */
function monthsEndingWith(today: string): string[] {
  const [year, month] = today.split("-").map(Number)
  return Array.from({ length: 12 }, (_, i) =>
    new Date(Date.UTC(year, month - 12 + i, 1)).toISOString().slice(0, 7)
  )
}

/** The [months] with their totals, as the backend answers the summary. */
export function summaryOf(months: MonthInOutResponse[]): MoneyInOutResponse {
  const sum = (figure: keyof TotalInOutResponse) =>
    months.reduce((total, month) => total + month[figure], 0)
  return {
    months,
    totals: {
      moneyInCents: sum("moneyInCents"),
      moneyOutCents: sum("moneyOutCents"),
      netCents: sum("netCents"),
    },
  }
}

/**
 * The summary of the 12 months ending with the client's `today`, from [totals], and a month's
 * transactions, from [transactions]. As the backend does, a request without its `today` or
 * `month` is refused (400), in its words.
 */
function moneyInOutOf(
  totals: () => Record<string, TotalInOutResponse>,
  transactions: () => Record<string, MonthTransactionResponse[]>
) {
  return [
    handleMoneyInOut(({ request }) => {
      const today = new URL(request.url).searchParams.get("today")
      if (!today) return problem(400, "today is required, as yyyy-MM-dd")
      return HttpResponse.json(
        summaryOf(
          monthsEndingWith(today).map((month) => ({
            month,
            ...(totals()[month] ?? zero),
          }))
        )
      )
    }),
    handleMonthTransactions(({ request }) => {
      const month = new URL(request.url).searchParams.get("month")
      if (!month) return problem(400, "month is required, as yyyy-MM")
      return HttpResponse.json(transactions()[month] ?? [])
    }),
  ]
}

/** December as it reads once an Import into Everyday has added its 3 rows. */
const decemberAfterImport = {
  totals: { moneyInCents: 502_000, moneyOutCents: -58_995, netCents: 443_005 },
  transactions: [
    transaction(17, "2026-12-15", "Coffee Corner", -550),
    transaction(16, "2026-12-14", "Coffee Corner", -550),
    transaction(15, "2026-12-14", "Bakery", -550),
    ...transactionsByMonth["2026-12"],
  ],
}

/** The months, whose December is [decemberAfterImport] for as long as [held] says so. */
function moneyWithImportWhile(held: () => boolean) {
  return moneyInOutOf(
    () =>
      held()
        ? { ...totalsByMonth, "2026-12": decemberAfterImport.totals }
        : totalsByMonth,
    () =>
      held()
        ? {
            ...transactionsByMonth,
            "2026-12": decemberAfterImport.transactions,
          }
        : transactionsByMonth
  )
}

/**
 * A backend whose December grows by [decemberAfterImport] once a file is imported into Everyday.
 * For a test that imports a file and reads the months again.
 */
export function moneyThatGrowsOnImport() {
  let imported = false
  return [
    ...importsThatGrow((created) => {
      imported = true
      return created
    }),
    ...moneyWithImportWhile(() => imported),
  ]
}

/** A later Import into Everyday, which added December's 3 newest rows. */
export const laterImport: Import = {
  ...firstImport,
  id: 2,
  importedAt: "2026-12-16T01:00:00Z",
  fileName: "statement.csv",
  added: 3,
  skipped: 2,
}

/**
 * A backend whose December is [decemberAfterImport] until [laterImport] is undone. For a test that
 * undoes an Import and reads the months again.
 */
export function moneyThatShrinksOnUndo() {
  const imports = [laterImport, firstImport]
  return [
    ...importsThatUndo(imports),
    ...moneyWithImportWhile(() => imports[0].status !== "UNDONE"),
  ]
}

/** The backend's refusal of an unpair whose two transactions aren't paired with each other. */
export const notPairedReason =
  "These two transactions are no longer paired as a Transfer"

/**
 * A backend whose December also has [pairedTransfer], until it is unpaired: [after] is then in its
 * place, by default the same two in no Transfer. Any other unpair, a second one included, is refused
 * (409), as the backend refuses it.
 */
export function moneyThatUnpairs(
  after: MonthTransactionResponse[] = pairedTransfer().map((side) => ({
    ...side,
    transfer: null,
  }))
) {
  let sides = pairedTransfer()
  const [out, into] = sides
  const december = totalsByMonth["2026-12"]
  const counted = (sign: 1 | -1) =>
    sides
      .filter((side) => !side.transfer && side.amountCents * sign > 0)
      .reduce((sum, side) => sum + side.amountCents, 0)
  return [
    ...moneyInOutOf(
      () => ({
        ...totalsByMonth,
        "2026-12": {
          moneyInCents: december.moneyInCents + counted(1),
          moneyOutCents: december.moneyOutCents + counted(-1),
          netCents: december.netCents + counted(1) + counted(-1),
        },
      }),
      () => ({
        ...transactionsByMonth,
        "2026-12": [...sides, ...transactionsByMonth["2026-12"]],
      })
    ),
    handleUnpairTransfer(({ params }) => {
      const isPair =
        params.outId === String(out.id) && params.intoId === String(into.id)
      if (!isPair || sides === after) return problem(409, notPairedReason)
      sides = after
      return new HttpResponse(null, { status: 204 })
    }),
  ]
}

export const moneyInOutHandlers = moneyInOutOf(
  () => totalsByMonth,
  () => transactionsByMonth
)
