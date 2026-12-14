import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { FileTextIcon, InboxIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { Amount } from "./amount"
import {
  type Direction,
  type SampleTransaction,
  months,
  transactions,
} from "./sample-data"
import { Block, BlockGrid, Example, Section } from "./showcase"

/** DESIGN.md's stat card: a caption, one headline figure, one muted comparison line. */
export function StatCard({
  title,
  cents,
  direction,
  comparison,
}: {
  title: string
  cents: number
  direction: Direction
  comparison: string
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle>
          <Amount cents={cents} direction={direction} large />
        </CardTitle>
      </CardHeader>
      <CardContent className="type-caption text-muted-foreground">
        {comparison}
      </CardContent>
    </Card>
  )
}

/** DESIGN.md's table: hairline rows, the amount last, right-aligned, the currency in its header. */
export function TransactionsTable({ rows }: { rows: SampleTransaction[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-20">Date</TableHead>
          <TableHead>Description</TableHead>
          <TableHead className="w-32">Category</TableHead>
          <TableHead className="w-28 text-right">Amount (AUD)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="type-figure text-muted-foreground">
              {row.date}
            </TableCell>
            <TableCell className="max-w-0 truncate">
              {row.description}
            </TableCell>
            <TableCell>
              <Badge variant="secondary">{row.category}</Badge>
            </TableCell>
            <TableCell className="text-right">
              <Amount cents={row.cents} direction={row.direction} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

const chartConfig = {
  in: { label: "Money in", color: "var(--money-in)" },
  out: { label: "Money out", color: "var(--money-out)" },
} satisfies ChartConfig

/** Money in against money out per month, the two series in the money colours. */
export function InOutChart() {
  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-56 w-full">
      <BarChart data={months} barGap={2}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={48}
          tickFormatter={(value: number) => `$${value / 1000}k`}
        />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="in"
          fill="var(--color-in)"
          radius={[3, 3, 0, 0]}
          maxBarSize={18}
        />
        <Bar
          dataKey="out"
          fill="var(--color-out)"
          radius={[3, 3, 0, 0]}
          maxBarSize={18}
        />
      </BarChart>
    </ChartContainer>
  )
}

function Cards() {
  return (
    <Block
      title="Stat card"
      use="One figure that answers one question about the month."
      wide
    >
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard
          title="Money in"
          cents={646_430}
          direction="in"
          comparison="+$240.00 vs November"
        />
        <StatCard
          title="Money out"
          cents={389_015}
          direction="out"
          comparison="−$1,350.20 vs November"
        />
        <StatCard
          title="Transfers"
          cents={150_000}
          direction="transfer"
          comparison="Not counted as spending"
        />
      </div>
    </Block>
  )
}

function Tables() {
  return (
    <Block
      title="Table"
      use="Transactions and anything listed by row. 36px rows, no stripes, amounts last."
      wide
    >
      <Card className="py-0">
        <TransactionsTable rows={transactions} />
      </Card>
      <Card className="py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Amount (AUD)</TableHead>
            </TableRow>
          </TableHeader>
        </Table>
        <Empty className="border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <InboxIcon />
            </EmptyMedia>
            <EmptyTitle>No transactions this month</EmptyTitle>
            <EmptyDescription>
              Import a CommBank CSV to see where the money went.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button size="sm">Import CSV</Button>
          </EmptyContent>
        </Empty>
      </Card>
    </Block>
  )
}

function Charts() {
  return (
    <Block
      title="Chart"
      use="Trends over months. In and out always take the money colours."
      wide
    >
      <Card>
        <CardHeader>
          <CardTitle>Money in and out</CardTitle>
          <CardDescription>The last six months</CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm">
              Details
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          <InOutChart />
        </CardContent>
      </Card>
    </Block>
  )
}

function Items() {
  return (
    <Block
      title="Item"
      use="A short list of things with an action each: imports, accounts."
    >
      <Example className="block p-0">
        <ItemGroup>
          {[
            "CSVData_Everyday_2026-12-12.csv",
            "CSVData_Saver_2026-12-01.csv",
          ].map((file, index) => (
            <div key={file}>
              {index > 0 && <ItemSeparator />}
              <Item size="sm">
                <ItemMedia variant="icon">
                  <FileTextIcon />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle className="truncate">{file}</ItemTitle>
                  <ItemDescription>
                    {index ? "38 rows · 1 Dec" : "142 rows · 12 Dec"}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Badge variant={index ? "in" : "warning"}>
                    {index ? "Imported" : "3 flagged"}
                  </Badge>
                </ItemActions>
              </Item>
            </div>
          ))}
        </ItemGroup>
      </Example>
    </Block>
  )
}

function Scrolling() {
  return (
    <Block
      title="Scroll area and separator"
      use="A long list in a fixed space; a rule between groups."
    >
      <Example className="block p-0">
        <ScrollArea className="h-44">
          <div className="flex flex-col p-4">
            {[...transactions, ...transactions].map((row, index) => (
              <div key={`${row.id}-${index}`}>
                {index > 0 && <Separator className="my-2" />}
                <div className="flex items-center justify-between gap-4">
                  <span className="truncate type-body">{row.description}</span>
                  <Amount cents={row.cents} direction={row.direction} />
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </Example>
    </Block>
  )
}

export function DataDisplay() {
  return (
    <Section
      id="data"
      title="Data display"
      lead="Figures first. Amounts are tabular and signed, coloured only by the way the money moved."
    >
      <BlockGrid>
        <Cards />
        <Tables />
        <Charts />
        <Items />
        <Scrolling />
      </BlockGrid>
    </Section>
  )
}
