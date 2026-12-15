import { months, stats } from "./sample-data"

const signed = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  signDisplay: "always",
})

it("compares each month stat with November as the month series has it", () => {
  // Given November in the series the chart draws
  const november = months.find((month) => month.month === "Nov")!
  for (const stat of stats) {
    // When a stat compares December with it
    const change = (stat.cents - november[stat.direction] * 100) / 100
    // Then the comparison is the series' own difference
    expect(stat.comparison).toBe(
      `${signed.format(change).replace("-", "−")} vs November`
    )
  }
})
