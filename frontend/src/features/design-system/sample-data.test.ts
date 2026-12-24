import { stats, year } from "./sample-data"

const signed = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  signDisplay: "always",
})

it("gives the year the totals its months come to", () => {
  // Given the months the chart draws
  const { months, totals } = year

  // When each of their figures is added up
  const sum = (figure: keyof typeof totals) =>
    months.reduce((cents, month) => cents + month[figure], 0)

  // Then the totals above the chart are those sums
  expect(totals).toEqual({
    moneyInCents: sum("moneyInCents"),
    moneyOutCents: sum("moneyOutCents"),
    netCents: sum("netCents"),
  })
})

it("compares each month stat with November as the month series has it", () => {
  // Given November in the series the chart draws
  const november = year.months.find((month) => month.month === "2026-11")!
  const cents = { in: november.moneyInCents, out: -november.moneyOutCents }
  for (const stat of stats) {
    // When a stat compares December with it
    const change = (stat.cents - cents[stat.direction]) / 100
    // Then the comparison is the series' own difference
    expect(stat.comparison).toBe(
      `${signed.format(change).replace("-", "−")} vs November`
    )
  }
})
