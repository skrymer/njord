import { screen, within } from "@testing-library/react"

import { renderWithProviders } from "../../../test/render"
import { MonthsChart } from "./months-chart"

/** The Net above a chart whose months come to [moneyIn] and [moneyOut], in cents. */
function netOf(moneyIn: number, moneyOut: number) {
  renderWithProviders(
    <MonthsChart
      months={[]}
      totals={{
        moneyInCents: moneyIn,
        moneyOutCents: -moneyOut,
        netCents: moneyIn - moneyOut,
      }}
      selected="2026-12"
      onSelect={() => {}}
    />
  )
  return within(screen.getByRole("group", { name: "Net" }))
}

it("names its bars and its line in a legend", () => {
  // Given months with money in and money out
  // When their chart shows
  netOf(614_000, 461_050)

  // Then the legend names Money in, Money out and Net
  const names = screen.getAllByRole("listitem").map((item) => item.textContent)
  expect(names).toEqual(["Money in", "Money out", "Net"])
})

it("points the trend arrow up, in money in's colour, when the months earned more than they spent", () => {
  // Given months with 6,140.00 in and 4,610.50 out
  // When their chart shows
  const net = netOf(614_000, 461_050)

  // Then the arrow beside their Net points up, in money in's colour
  expect(net.getByRole("img", { name: "Up" })).toHaveClass("text-money-in")
  expect(net.queryByRole("img", { name: "Down" })).not.toBeInTheDocument()
})

it("points the trend arrow down, in money out's colour, when the months spent more than they earned", () => {
  // Given months with 4,480.00 in and 5,890.00 out
  // When their chart shows
  const net = netOf(448_000, 589_000)

  // Then the arrow beside their Net points down, in money out's colour
  expect(net.getByRole("img", { name: "Down" })).toHaveClass("text-money-out")
  expect(net.queryByRole("img", { name: "Up" })).not.toBeInTheDocument()
})

it("shows no trend arrow when the months come to nothing", () => {
  // Given months with no transactions
  // When their chart shows
  const net = netOf(0, 0)

  // Then their Net is zero, with no arrow beside it
  expect(net.getByText("0.00")).toBeVisible()
  expect(net.queryByRole("img")).not.toBeInTheDocument()
})
