import { stats, year } from "./sample-data"

const signed = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  signDisplay: "always",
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
