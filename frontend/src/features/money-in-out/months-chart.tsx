import { useId } from "react"
import { format } from "date-fns"
import {
  Area,
  Bar,
  type BarShapeProps,
  CartesianGrid,
  ComposedChart,
  DefaultZIndexes,
  type DotItemDotProps,
  Line,
  Rectangle,
  ReferenceLine,
  usePlotArea,
  XAxis,
  type XAxisTickContentProps,
  YAxis,
  ZIndexLayer,
} from "recharts"
import { TrendingDownIcon, TrendingUpIcon } from "lucide-react"

import type { MonthInOutResponse, TotalInOutResponse } from "@/api/generated"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"

import { dateOf, monthName } from "./months"
import { SignedAmount } from "./signed-amount"

const chartConfig = {
  moneyIn: { label: "Money in", color: "var(--money-in)" },
  moneyOut: { label: "Money out", color: "var(--money-out)" },
  net: { label: "Net", color: "var(--primary)" },
} satisfies ChartConfig

/** The amount axis's whole dollars: "$5,000". */
const dollars = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
})

/** A month with what the chart draws of it, in dollars: Money out as its size, so both bars rise from zero. */
const rowOf = (month: MonthInOutResponse) => ({
  ...month,
  moneyIn: month.moneyInCents / 100,
  moneyOut: Math.abs(month.moneyOutCents) / 100,
  net: month.netCents / 100,
})

type MonthRow = ReturnType<typeof rowOf>

/** All the months' Net, with which way it went, then their Money in and Money out. */
function ChartTotals({ totals }: { totals: TotalInOutResponse }) {
  const { moneyInCents, moneyOutCents, netCents } = totals
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div role="group" aria-label="Net" className="flex items-center gap-3">
        <span className="text-body text-muted-foreground">Net</span>
        <SignedAmount cents={netCents} large />
        {netCents > 0 && (
          <TrendingUpIcon
            role="img"
            aria-label="Up"
            className="text-money-in"
          />
        )}
        {netCents < 0 && (
          <TrendingDownIcon
            role="img"
            aria-label="Down"
            className="text-money-out"
          />
        )}
      </div>
      <Badge variant="in" role="group" aria-label="Money in">
        In <SignedAmount cents={moneyInCents} />
      </Badge>
      <Badge variant="out" role="group" aria-label="Money out">
        Out <SignedAmount cents={moneyOutCents} />
      </Badge>
    </div>
  )
}

/** What the chart's bars and its line stand for. */
function ChartKey() {
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 text-label text-muted-foreground">
      <li className="flex items-center gap-2">
        <span className="size-3 rounded-sm bg-money-in" />
        {chartConfig.moneyIn.label}
      </li>
      <li className="flex items-center gap-2">
        <span className="size-3 rounded-sm bg-money-out" />
        {chartConfig.moneyOut.label}
      </li>
      <li className="flex items-center gap-2">
        <span className="flex h-0.5 w-5 items-center justify-center bg-primary">
          <span className="size-2 shrink-0 rounded-full bg-primary" />
        </span>
        {chartConfig.net.label}
      </li>
    </ul>
  )
}

/** A series' colour fading down the chart, between two opacities. */
function Gradient({
  id,
  series,
  from = 1,
  to,
}: {
  id: string
  series: keyof typeof chartConfig
  from?: number
  to: number
}) {
  const colour = `var(--color-${series})`
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={colour} stopOpacity={from} />
      <stop offset="1" stopColor={colour} stopOpacity={to} />
    </linearGradient>
  )
}

/** The room at the foot of the plot for the months' names, under the lowest amount. */
const MONTH_NAMES_HEIGHT = 30

/**
 * Each month's full-height share of the plot, its name included, as a radio button behind the
 * marks: the browser gives it its keyboard and focus.
 */
function MonthColumns({
  months,
  selected,
  onSelect,
}: {
  months: MonthInOutResponse[]
  selected: string
  onSelect: (month: string) => void
}) {
  const plot = usePlotArea()
  const name = useId()
  if (!plot) return null
  return (
    <ZIndexLayer zIndex={DefaultZIndexes.grid - 1}>
      <foreignObject {...plot}>
        <div
          role="radiogroup"
          aria-label="Month"
          className="grid h-full auto-cols-fr grid-flow-col"
        >
          {months.map(({ month }) => (
            <label
              key={month}
              className="pointer-events-auto relative cursor-pointer rounded-lg border border-transparent ring-ring ring-inset not-has-checked:hover:bg-muted/70 has-checked:border-primary/40 has-checked:bg-primary/15 has-focus-visible:ring-2"
            >
              {/* As large as its column, border included: a focused dot at the column's top would scroll
                  the page up to it, and a press beside it would focus Recharts' layer, outlining the plot. */}
              <input
                type="radio"
                name={name}
                className="absolute -inset-px cursor-pointer appearance-none outline-hidden"
                checked={month === selected}
                onChange={() => onSelect(month)}
              />
              <span className="sr-only">{monthName(month)}</span>
            </label>
          ))}
        </div>
      </foreignObject>
    </ZIndexLayer>
  )
}

/**
 * One column per month: its Money in and Money out side by side, both rising from zero. Clicking
 * anywhere in a column selects its month.
 */
export function MonthsChart({
  months,
  totals,
  selected,
  onSelect,
}: {
  months: MonthInOutResponse[]
  totals: TotalInOutResponse
  selected: string
  onSelect: (month: string) => void
}) {
  const titleId = useId()
  const gradientId = useId()
  const data = months.map(rowOf)
  return (
    <Card role="region" aria-labelledby={titleId}>
      <CardHeader>
        <CardTitle id={titleId}>Last 12 months</CardTitle>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <ChartTotals totals={totals} />
          <ChartKey />
        </div>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={chartConfig}
          // The marks let a click through to the month's radio button behind them.
          className="aspect-auto h-80 w-full [&_.recharts-surface]:pointer-events-none"
        >
          {/* The months' radio buttons are its keyboard, not Recharts' own layer. */}
          <ComposedChart
            data={data}
            accessibilityLayer={false}
            barCategoryGap="18%"
          >
            <defs>
              <Gradient
                id={`${gradientId}-moneyIn`}
                series="moneyIn"
                to={0.7}
              />
              <Gradient
                id={`${gradientId}-moneyOut`}
                series="moneyOut"
                to={0.7}
              />
              <Gradient
                id={`${gradientId}-net`}
                series="net"
                from={0.35}
                to={0}
              />
            </defs>
            <MonthColumns
              months={months}
              selected={selected}
              onSelect={onSelect}
            />
            {/* A line for each amount only, so none at the plot's foot, under the months' names. */}
            <CartesianGrid
              vertical={false}
              strokeDasharray="4 4"
              syncWithTicks
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  labelFormatter={(month) => monthName(String(month))}
                  // The figures as the cards show them: Amounts, signed and coloured by direction.
                  formatter={(_, name, item) => {
                    const series = name as keyof typeof chartConfig
                    const row = item.payload as MonthRow
                    return (
                      <div className="flex flex-1 items-center justify-between gap-4 leading-none">
                        <span className="text-muted-foreground">
                          {chartConfig[series].label}
                        </span>
                        <SignedAmount cents={row[`${series}Cents`]} />
                      </div>
                    )
                  }}
                />
              }
            />
            <XAxis
              dataKey="month"
              // Inside the plot, so pointing at a name shows its month's figures as its column does.
              mirror
              tickMargin={16}
              // Every month's name: Recharts would drop some in a narrow window, the selected one's too.
              interval={0}
              tickLine={false}
              axisLine={false}
              tick={({ x, y, payload }: XAxisTickContentProps) => {
                const month = String(payload.value)
                return (
                  <text
                    x={x}
                    y={y}
                    dy="0.71em"
                    textAnchor="middle"
                    className={
                      month === selected
                        ? "fill-foreground font-strong"
                        : "fill-muted-foreground"
                    }
                  >
                    {format(dateOf(month), "MMM")}
                  </text>
                )
              }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width="auto"
              padding={{ bottom: MONTH_NAMES_HEIGHT }}
              // Its labels are whole dollars, so a tick between two would repeat one.
              allowDecimals={false}
              tick={{ className: "fill-muted-foreground" }}
              // The minus sign the Amounts have, not the formatter's hyphen.
              tickFormatter={(value: number) =>
                dollars.format(value).replace("-", "−")
              }
            />
            {(["moneyIn", "moneyOut"] as const).map((series) => (
              <Bar
                key={series}
                dataKey={series}
                fill={`url(#${gradientId}-${series})`}
                isAnimationActive={false}
                shape={(props: BarShapeProps) => {
                  const { month } = props.payload as MonthRow
                  return (
                    <Rectangle
                      {...props}
                      radius={6}
                      aria-label={`${monthName(month)}, ${chartConfig[series].label.toLowerCase()}`}
                    />
                  )
                }}
              />
            ))}
            <ReferenceLine y={0} />
            <Area
              dataKey="net"
              type="monotone"
              stroke="none"
              fill={`url(#${gradientId}-net)`}
              fillOpacity={1}
              activeDot={false}
              tooltipType="none"
              isAnimationActive={false}
            />
            <Line
              dataKey="net"
              type="monotone"
              stroke="var(--color-net)"
              strokeWidth={3}
              className="drop-shadow-glow"
              isAnimationActive={false}
              activeDot={false}
              dot={({ cx, cy, payload }: DotItemDotProps) => {
                const { month } = payload as MonthRow
                return (
                  <circle
                    key={month}
                    cx={cx}
                    cy={cy}
                    r={5}
                    stroke="var(--color-net)"
                    className="fill-card stroke-2"
                    aria-label={`${monthName(month)}, net`}
                  />
                )
              }}
            />
          </ComposedChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
