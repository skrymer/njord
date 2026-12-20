import { useId } from "react"
import { format, parse } from "date-fns"
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts"

import type { MonthInOutResponse } from "@/api/generated"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"

const chartConfig = {
  moneyIn: { label: "Money in", color: "var(--money-in)" },
  moneyOut: { label: "Money out", color: "var(--money-out)" },
} satisfies ChartConfig

/** A month as the API sends it, `yyyy-MM`, as a date. */
function dateOf(month: string) {
  return parse(month, "yyyy-MM", new Date())
}

/**
 * One column per month: money in stacked above the zero line, money out (negative) below it. The
 * selected month is drawn solid and the others faded; clicking anywhere in a column selects it.
 */
export function MonthsChart({
  months,
  selected,
  onSelect,
}: {
  months: MonthInOutResponse[]
  selected: string
  onSelect: (month: string) => void
}) {
  const titleId = useId()
  const data = months.map((m) => ({
    month: m.month,
    moneyIn: m.moneyInCents / 100,
    moneyOut: m.moneyOutCents / 100,
  }))
  return (
    <Card role="region" aria-labelledby={titleId}>
      <CardHeader>
        <CardTitle id={titleId}>Last 12 months</CardTitle>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={chartConfig}
          className="aspect-auto h-56 w-full"
        >
          <BarChart
            data={data}
            stackOffset="sign"
            onClick={({ activeIndex }) => {
              // None until the pointer has moved over a column.
              if (activeIndex == null) return
              const month = data[Number(activeIndex)]?.month
              if (month) onSelect(month)
            }}
          >
            <CartesianGrid vertical={false} />
            {/* Recharts tracks the column under the pointer through its tooltip. */}
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(month) =>
                    format(dateOf(String(month)), "MMMM yyyy")
                  }
                />
              }
            />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickFormatter={(month: string) => format(dateOf(month), "MMM")}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={48}
              tickFormatter={(value: number) => `$${value / 1000}k`}
            />
            {(["moneyIn", "moneyOut"] as const).map((series) => (
              <Bar
                key={series}
                dataKey={series}
                stackId="month"
                fill={`var(--color-${series})`}
                maxBarSize={24}
              >
                {data.map(({ month }) => (
                  <Cell
                    key={month}
                    aria-label={`${format(dateOf(month), "MMMM yyyy")}, ${chartConfig[series].label.toLowerCase()}`}
                    fillOpacity={month === selected ? 1 : 0.35}
                  />
                ))}
              </Bar>
            ))}
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
