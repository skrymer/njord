import { HttpResponse } from "msw"

import type {
  AmbiguousTransfersResponse,
  Import,
  MoneyInOutResponse,
  MonthInOutResponse,
  MonthTransactionResponse,
  TotalInOutResponse,
  UnpairedTransactionResponse,
} from "@/api/generated"
import {
  handleAmbiguousTransfers,
  handleMoneyInOut,
  handleMonthTransactions,
  handlePairTransfer,
  handleRejectMatch,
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

/** A third, whose money in can fit the same money out as [saver]'s. */
const rabo = { id: 3, name: "Rabo", institution: "COMMBANK" } as const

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
    rejectedMatches: [],
  }
}

/** [transaction] as another names it: the other side of its Transfer or of its rejected match. */
function sideOf({
  id,
  date,
  description,
  account,
  amountCents,
}: MonthTransactionResponse) {
  return { id, date, description, account, amountCents }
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
  return [
    { ...out, transfer: sideOf(into), rejectedMatches: [] },
    { ...into, transfer: sideOf(out), rejectedMatches: [] },
  ]
}

/** [out] and [into] unpaired, their match rejected, each carrying the other as the backend sends it. */
export function rejectedPairOf(
  out: MonthTransactionResponse,
  into: MonthTransactionResponse
): MonthTransactionResponse[] {
  return [
    { ...out, transfer: null, rejectedMatches: [sideOf(into)] },
    { ...into, transfer: null, rejectedMatches: [sideOf(out)] },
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

/** The months, whose December also has [rows]: those in no Transfer count in its totals. */
function decemberWith(rows: () => MonthTransactionResponse[]) {
  const december = totalsByMonth["2026-12"]
  const counted = (sign: 1 | -1) =>
    rows()
      .filter((row) => !row.transfer && row.amountCents * sign > 0)
      .reduce((sum, row) => sum + row.amountCents, 0)
  return moneyInOutOf(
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
      "2026-12": [...rows(), ...transactionsByMonth["2026-12"]],
    })
  )
}

/**
 * A backend whose December also has [pairedTransfer], until it is unpaired: [after] is then in its
 * place, by default the same two in no Transfer, their match rejected. Any other unpair, a second
 * one included, is refused (409), as the backend refuses it.
 */
export function moneyThatUnpairs(
  after: MonthTransactionResponse[] = unpairedTransfer()
) {
  let sides = pairedTransfer()
  const [out, into] = sides
  return [
    ...decemberWith(() => sides),
    handleUnpairTransfer(({ params }) => {
      const isPair =
        params.outId === String(out.id) && params.intoId === String(into.id)
      if (!isPair || sides === after) return problem(409, notPairedReason)
      sides = after
      return new HttpResponse(null, { status: 204 })
    }),
  ]
}

/** [pairedTransfer]'s two once the user has unpaired them. */
export function unpairedTransfer(): MonthTransactionResponse[] {
  const [out, into] = pairedTransfer()
  return rejectedPairOf(out, into)
}

/**
 * [pairedTransfer]'s two once unpaired, and its money in paired with Rabo's money out since: its money
 * out is then in no Transfer, and its rejected match is no longer one to pair.
 */
export function unpairedAndTaken(): MonthTransactionResponse[] {
  const [out, into] = pairedTransfer()
  const taker = transaction(23, "2026-12-08", "To Saver", -150_000, rabo)
  return [{ ...out, transfer: null }, ...pairOf(taker, into)]
}

/** 500.00 out of Everyday that fits both Saver's and Rabo's money in. */
export function oneOutTwoIn(): MonthTransactionResponse[] {
  return [
    transaction(33, "2026-12-03", "Payment received", 50_000, rabo),
    transaction(32, "2026-12-02", "Transfer from xx1187", 50_000, saver),
    transaction(31, "2026-12-01", "Transfer to xx4021", -50_000),
  ]
}

/** [oneOutTwoIn], the user having rejected both its matches. */
export function oneOutRejectedWithTwo(): MonthTransactionResponse[] {
  const [ofRabo, ofSaver, out] = oneOutTwoIn()
  return [
    rejectedPairOf(out, ofRabo)[1],
    rejectedPairOf(out, ofSaver)[1],
    { ...out, rejectedMatches: [sideOf(ofRabo), sideOf(ofSaver)] },
  ]
}

/** 80.00 out of Everyday and out of Saver, each fitting both of Rabo's money in. */
export function twoOutTwoIn(): MonthTransactionResponse[] {
  return [
    transaction(44, "2026-12-08", "Second top-up", 8_000, rabo),
    transaction(43, "2026-12-07", "First top-up", 8_000, rabo),
    transaction(42, "2026-12-06", "To Rabo from savings", -8_000, saver),
    transaction(41, "2026-12-05", "To Rabo", -8_000),
  ]
}

/** The backend's refusal of a pair or a rejection of two that are no longer both unpaired. */
export const cannotPairReason =
  "One of these two transactions is already paired, or its Import was undone"

type Pair = readonly [
  out: MonthTransactionResponse,
  into: MonthTransactionResponse,
]

/** Those of [possible] of one amount, as one group each: all such rows here fit each other somehow. */
function groupsOf(possible: Pair[]): AmbiguousTransfersResponse[] {
  const amounts = new Set(possible.map(([, into]) => into.amountCents))
  return [...amounts]
    .map((amount) => possible.filter(([, into]) => into.amountCents === amount))
    .filter((group) => group.length > 1)
    .map((group) => {
      const listed = (side: 0 | 1): UnpairedTransactionResponse[] =>
        [...new Set(group.map((pair) => pair[side]))]
          .toSorted((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
          .map(({ id, date, description, account }) => ({
            id,
            date,
            description,
            account,
            candidateIds: group
              .filter((pair) => pair[side].id === id)
              .map((pair) => pair[1 - side].id),
          }))
      return {
        amountCents: group[0][1].amountCents,
        outs: listed(0),
        intos: listed(1),
      }
    })
    .toSorted((a, b) => newest(b).localeCompare(newest(a)))
}

const newest = ({ outs, intos }: AmbiguousTransfersResponse) =>
  [...outs, ...intos]
    .map(({ date }) => date)
    .toSorted()
    .at(-1)!

/**
 * A backend whose December also has [rows], all within 5 days where they fit, and which pairs and
 * rejects them as the backend does: after each it pairs any two left with only each other. A pair
 * or a rejection of two that aren't both unpaired is refused (409), in the backend's words.
 */
export function moneyThatPairs(rows: MonthTransactionResponse[]) {
  let held = rows
  const possible = (): Pair[] => {
    const unpaired = held.filter((row) => !row.transfer)
    return unpaired
      .filter((out) => out.amountCents < 0)
      .flatMap((out) =>
        unpaired
          .filter(
            (into) =>
              into.amountCents === -out.amountCents &&
              into.account.id !== out.account.id &&
              !out.rejectedMatches.some(({ id }) => id === into.id)
          )
          .map((into) => [out, into] as const)
      )
  }
  const replace = (changed: MonthTransactionResponse[]) => {
    held = held.map((row) => changed.find(({ id }) => id === row.id) ?? row)
  }
  const pairThoseLeft = () => {
    const all = possible()
    const alone = all.filter(
      ([out, into]) =>
        all.filter((pair) => pair[0] === out || pair[1] === into).length === 1
    )
    alone.forEach(([out, into]) => replace(pairOf(out, into)))
    return HttpResponse.json({
      thenPaired: alone.map(([out, into]) => ({
        out: { account: out.account, date: out.date },
        into: { account: into.account, date: into.date },
      })),
    })
  }
  const unpairedTwo = (params: { outId: string; intoId: string }) => {
    const two = [params.outId, params.intoId].map((id) =>
      held.find((row) => String(row.id) === id && !row.transfer)
    )
    return two[0] && two[1] ? ([two[0], two[1]] as const) : undefined
  }
  return [
    // A rejected match is on neither row once either is paired.
    ...decemberWith(() =>
      held.map((row) => ({
        ...row,
        rejectedMatches: row.rejectedMatches.filter(
          ({ id }) => !held.find((other) => other.id === id)?.transfer
        ),
      }))
    ),
    handleAmbiguousTransfers(() => HttpResponse.json(groupsOf(possible()))),
    handlePairTransfer(({ params }) => {
      const two = unpairedTwo(params)
      if (!two) return problem(409, cannotPairReason)
      replace(pairOf(...two))
      return pairThoseLeft()
    }),
    handleRejectMatch(({ params }) => {
      const two = unpairedTwo(params)
      if (!two) return problem(409, cannotPairReason)
      const [out, into] = two
      replace([
        { ...out, rejectedMatches: [...out.rejectedMatches, sideOf(into)] },
        { ...into, rejectedMatches: [...into.rejectedMatches, sideOf(out)] },
      ])
      return pairThoseLeft()
    }),
  ]
}

export const moneyInOutHandlers = [
  handleAmbiguousTransfers({ body: [] }),
  ...moneyInOutOf(
    () => totalsByMonth,
    () => transactionsByMonth
  ),
]
