import { useId } from "react"
import { format } from "date-fns"
import {
  Bar,
  BarChart,
  type BarShapeProps,
  CartesianGrid,
  Cell,
  Rectangle,
  XAxis,
  YAxis,
} from "recharts"

import type { MonthInOutResponse } from "@/api/generated"
import { Amount } from "@/components/amount"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"

import { dateOf, monthName } from "./months"

const chartConfig = {
  moneyIn: { label: "Money in", color: "var(--money-in)" },
  moneyOut: { label: "Money out", color: "var(--money-out)" },
} satisfies ChartConfig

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
          <BarChart data={data} stackOffset="sign">
            <CartesianGrid vertical={false} />
            {/* Recharts tracks the column under the pointer through its tooltip. */}
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(month) => monthName(String(month))}
                  // The figures as the cards show them: Amounts, signed and coloured by direction.
                  formatter={(value, series) => (
                    <div className="flex flex-1 items-center justify-between gap-4 leading-none">
                      <span className="text-muted-foreground">
                        {chartConfig[series as keyof typeof chartConfig].label}
                      </span>
                      <Amount
                        cents={Math.abs(Math.round(Number(value) * 100))}
                        direction={series === "moneyOut" ? "out" : "in"}
                      />
                    </div>
                  )}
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
                // A month's column is its full-height slot, so a month with a small or no bar can be
                // clicked; the chart's own click can't tell an axis or a margin from a column.
                // Without a label of its own: Recharts copies each Cell's onto its slot.
                background={{ fill: "transparent", "aria-label": undefined }}
                // Recharts drops a zero-height bar, and its slot with it, unless the shape is our own.
                shape={(props: BarShapeProps) => <Rectangle {...props} />}
                onClick={({ payload }) => onSelect(payload.month)}
              >
                {data.map(({ month }) => (
                  <Cell
                    key={month}
                    aria-label={`${monthName(month)}, ${chartConfig[series].label.toLowerCase()}`}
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
