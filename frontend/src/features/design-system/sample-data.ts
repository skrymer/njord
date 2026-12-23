/** Made-up figures in njord's domain, so every example reads like the app it styles. */

import type { Direction } from "@/components/amount"

export type SampleTransaction = {
  id: string
  date: string
  description: string
  /**
   * None on the sample transfer, so the table shows its muted "Transfer" label. Whether a
   * transfer's transactions carry a Category is the CommBank import's to settle.
   */
  category: string | null
  account: string
  direction: Direction
  /** Whole cents, never negative: the direction carries the sign. */
  cents: number
}

export const transactions: SampleTransaction[] = [
  {
    id: "t1",
    date: "12 Dec",
    description: "Salary ACME PTY LTD",
    category: "Income",
    account: "Everyday",
    direction: "in",
    cents: 642_118,
  },
  {
    id: "t2",
    date: "11 Dec",
    description: "Woolworths 1234 Newtown",
    category: "Groceries",
    account: "Everyday",
    direction: "out",
    cents: 18_745,
  },
  {
    id: "t3",
    date: "11 Dec",
    description: "Transfer to NetBank Saver",
    category: null,
    account: "Everyday",
    direction: "transfer",
    cents: 150_000,
  },
  {
    id: "t4",
    date: "10 Dec",
    description: "Opal Travel Sydney",
    category: "Transport",
    account: "Everyday",
    direction: "out",
    cents: 5_000,
  },
  {
    id: "t5",
    date: "9 Dec",
    description:
      "Direct Debit 402839 Sydney Water Corporation Quarterly Account 1120 448 973",
    category: "Utilities",
    account: "Everyday",
    direction: "out",
    cents: 31_260,
  },
  {
    id: "t6",
    date: "8 Dec",
    description: "Interest credit",
    category: "Income",
    account: "NetBank Saver",
    direction: "in",
    cents: 4_312,
  },
]

export const months = [
  { month: "Jul", in: 6_540, out: 4_980 },
  { month: "Aug", in: 6_420, out: 5_610 },
  { month: "Sep", in: 6_880, out: 4_720 },
  { month: "Oct", in: 6_420, out: 6_930 },
  { month: "Nov", in: 7_010, out: 5_240 },
  { month: "Dec", in: 6_460, out: 3_890 },
]

const monthInOut = (month: string, moneyIn: number, moneyOut: number) => ({
  month,
  moneyInCents: moneyIn * 100,
  moneyOutCents: -moneyOut * 100,
  netCents: (moneyIn - moneyOut) * 100,
})

/** The year the months above end, and its totals, as the API answers them. */
export const year = {
  months: [
    monthInOut("2026-01", 5_620, 4_430),
    monthInOut("2026-02", 4_480, 5_890),
    monthInOut("2026-03", 6_120, 3_980),
    monthInOut("2026-04", 5_200, 4_710),
    monthInOut("2026-05", 5_200, 3_650),
    monthInOut("2026-06", 7_340, 4_890),
    monthInOut("2026-07", 6_540, 4_980),
    monthInOut("2026-08", 6_420, 5_610),
    monthInOut("2026-09", 6_880, 4_720),
    monthInOut("2026-10", 6_420, 6_930),
    monthInOut("2026-11", 7_010, 5_240),
    monthInOut("2026-12", 6_460, 3_890),
  ],
  totals: {
    moneyInCents: 7_369_000,
    moneyOutCents: -5_892_000,
    netCents: 1_477_000,
  },
}

export const accounts = ["Everyday", "NetBank Saver", "Credit card"]

export const stats = [
  {
    title: "Money in",
    cents: 646_430,
    direction: "in",
    comparison: "−$545.70 vs November",
  },
  {
    title: "Money out",
    cents: 389_015,
    direction: "out",
    comparison: "−$1,349.85 vs November",
  },
] as const satisfies readonly {
  title: string
  cents: number
  direction: Direction
  comparison: string
}[]

export const imports = [
  {
    file: "CSVData_Everyday_2026-12-12.csv",
    meta: "142 rows · 12 Dec",
    status: "warning",
    statusText: "3 flagged",
  },
  {
    file: "CSVData_Saver_2026-12-01.csv",
    meta: "38 rows · 1 Dec",
    status: "success",
    statusText: "Imported",
  },
] as const
