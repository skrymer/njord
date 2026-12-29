import { useEffect, useRef, useState } from "react"
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { format } from "date-fns"
import { InboxIcon } from "lucide-react"

import type {
  MonthInOutResponse,
  MonthTransactionResponse,
} from "@/api/generated"
import {
  ambiguousTransfersOptions,
  ambiguousTransfersQueryKey,
  moneyInOutOptions,
  moneyInOutQueryKey,
  monthTransactionsOptions,
  monthTransactionsQueryKey,
} from "@/api/generated/@tanstack/react-query.gen"
import { LoadError } from "@/components/load-error"
import { SkeletonRows } from "@/components/skeleton-rows"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ImportDialog } from "@/features/imports"

import { MonthsChart } from "./months-chart"
import { monthName } from "./months"
import { SignedAmount } from "./signed-amount"
import { RejectedMatchSheet } from "./rejected-match-sheet"
import { type OpenedRow, TransactionRow } from "./transaction-row"
import { TransferReview } from "./transfer-review"
import { TransferSheet } from "./transfer-sheet"

/** The screen's shape while its months load: the chart, the cards and the table's rows. */
function MonthsLoading() {
  return (
    <div
      role="status"
      aria-label="Loading Money in & out"
      className="flex flex-col gap-6"
    >
      <Card>
        <CardHeader>
          <Skeleton className="h-5.5 w-32" />
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <Skeleton className="h-8 w-116 max-w-full" />
            <Skeleton className="h-4.5 w-63" />
          </div>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-80 w-full" />
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        {["in", "out", "net"].map((card) => (
          <Card key={card} size="sm">
            <CardHeader>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-36" />
            </CardHeader>
          </Card>
        ))}
      </div>
      <Card size="sm">
        <CardContent className="flex flex-col gap-2">
          <SkeletonRows />
        </CardContent>
      </Card>
    </div>
  )
}

/** The figure of one stat card, as a group the card's caption names. */
function StatCard({ title, cents }: { title: string; cents: number }) {
  return (
    <Card size="sm" role="group" aria-label={title}>
      <CardHeader>
        <CardDescription>{title}</CardDescription>
        <CardTitle>
          <SignedAmount cents={cents} large />
        </CardTitle>
      </CardHeader>
    </Card>
  )
}

/** A month's Money in, Money out and Net, as the backend summed them. */
function MonthFigures({ month }: { month: MonthInOutResponse }) {
  return (
    <section
      aria-label={monthName(month.month)}
      className="grid gap-4 lg:grid-cols-3"
    >
      <StatCard title="Money in" cents={month.moneyInCents} />
      <StatCard title="Money out" cents={month.moneyOutCents} />
      <StatCard title="Net" cents={month.netCents} />
    </section>
  )
}

/** The month list, newest first. */
function MonthSelect({
  months,
  value,
  onChange,
}: {
  months: MonthInOutResponse[]
  value: string
  onChange: (month: string) => void
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label="Month" className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {months.toReversed().map(({ month }) => (
          <SelectItem key={month} value={month}>
            {monthName(month)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** How long the last month's rows may stand in for another month's, in milliseconds. */
const STAND_IN_LIMIT = 300

/**
 * The rows on screen when a month started loading, to stay in its table until its own [rows] come,
 * so it doesn't flicker. None after an empty month or a failed one, nor once they have stood in for
 * [STAND_IN_LIMIT].
 */
function useStandInRows(
  month: string,
  rows: MonthTransactionResponse[] | undefined,
  isPending: boolean
) {
  const [shown, setShown] = useState(rows)
  if (!isPending && rows !== shown) setShown(rows)
  useEffect(() => {
    if (!isPending) return
    const timer = setTimeout(() => setShown(undefined), STAND_IN_LIMIT)
    return () => clearTimeout(timer)
  }, [month, isPending])
  return isPending && shown?.length ? shown : undefined
}

/**
 * The month's transactions across all Accounts, in the backend's order: newest first.
 * While the screen's own error shows, its failure shows there: one banner per screen.
 */
function MonthTransactions({
  month,
  screenFailed,
}: {
  month: string
  screenFailed: boolean
}) {
  const { data, isPending, isError, error, refetch } = useQuery(
    monthTransactionsOptions({ query: { month } })
  )
  const standIn = useStandInRows(month, data, isPending)
  const isLoading = isPending && !standIn
  const transactions = data ?? standIn ?? []
  // Held here, not in its row, which may have nothing to open once its Transfer or match changes.
  const [opened, setOpened] = useState<OpenedRow>()
  return (
    <>
      {/* Above the rows, which stay: they are what the cards' figures add up. */}
      {isError && !screenFailed && (
        <LoadError
          title={`${monthName(month)}'s transactions couldn't load`}
          error={error}
          onRetry={() => void refetch()}
        />
      )}
      {/* A scroll container round the table would hold its sticky header: the page scrolls. */}
      <Card className="gap-0 overflow-clip py-0 [&_[data-slot=table-container]]:overflow-visible">
        {/* Busy while another month's rows stand in, so a screen reader doesn't read them as its own. */}
        <Table
          aria-label={`${monthName(month)}'s transactions`}
          aria-busy={standIn !== undefined}
        >
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              <TableHead className="w-20">Date</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="w-40">Account</TableHead>
              <TableHead className="w-32 text-right">Amount (AUD)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell colSpan={4}>
                  <div
                    role="status"
                    aria-label={`Loading ${monthName(month)}'s transactions`}
                    className="flex flex-col gap-2 py-1"
                  >
                    <SkeletonRows />
                  </div>
                </TableCell>
              </TableRow>
            )}
            {!isLoading && !isError && transactions.length === 0 && (
              <TableRow>
                {/* No Import CSV here: the screen's header has the view's one. */}
                <TableCell colSpan={4}>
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
                  </Empty>
                </TableCell>
              </TableRow>
            )}
            {transactions.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                onOpen={setOpened}
              />
            ))}
          </TableBody>
        </Table>
      </Card>
      {opened && (
        <OpenedRowSheet
          transaction={opened.transaction}
          onClosed={() => {
            opened.returnFocus()
            setOpened(undefined)
          }}
        />
      )}
    </>
  )
}

/** The sheet of an opened row: its Transfer's, or its rejected matches'. */
function OpenedRowSheet({
  transaction,
  onClosed,
}: {
  transaction: MonthTransactionResponse
  onClosed: () => void
}) {
  const { transfer } = transaction
  return transfer ? (
    <TransferSheet
      transaction={transaction}
      transfer={transfer}
      onClosed={onClosed}
    />
  ) : (
    <RejectedMatchSheet transaction={transaction} onClosed={onClosed} />
  )
}

/**
 * The user's local day as `yyyy-MM-dd`, read again every minute, so a screen left open moves on.
 * Not one timer set for midnight: its delay pauses while the computer sleeps, and a clock or zone
 * change can fire it while the old day still shows.
 */
function useToday() {
  const [today, setToday] = useState(() => format(new Date(), "yyyy-MM-dd"))
  useEffect(() => {
    const timer = setInterval(
      () => setToday(format(new Date(), "yyyy-MM-dd")),
      60_000
    )
    return () => clearInterval(timer)
  }, [])
  return today
}

/** The Money in & out screen: the last 12 months, ending with the user's current month. */
export function MoneyInOutScreen() {
  const today = useToday()
  const heading = useRef<HTMLHeadingElement>(null)
  const queryClient = useQueryClient()
  const { data, isPending, isError, error, refetch } = useQuery({
    ...moneyInOutOptions({ query: { today } }),
    // The last day's months stay on screen while the new day's load.
    placeholderData: keepPreviousData,
  })
  const toPair = useQuery(ambiguousTransfersOptions())
  const screenFailed = isError || toPair.isError
  // And under the error when they fail: a failed query hands back no data, placeholder or not.
  const [lastLoaded, setLastLoaded] = useState(data)
  if (data && data !== lastLoaded) setLastLoaded(data)
  const summary = data ?? lastLoaded
  const months = summary?.months ?? []
  const [chosen, setChosen] = useState<string>()
  // The current month until the user picks another.
  const selected = months.find((m) => m.month === chosen) ?? months.at(-1)
  return (
    <div className="flex flex-col gap-6 p-6">
      <header className="flex items-center justify-between gap-4">
        <h1 ref={heading} tabIndex={-1} className="text-page-title">
          Money in & out
        </h1>
        <div className="flex items-center gap-2">
          {selected && (
            <MonthSelect
              months={months}
              value={selected.month}
              onChange={setChosen}
            />
          )}
          <ImportDialog />
        </div>
      </header>
      {isPending && <MonthsLoading />}
      {screenFailed && (
        <LoadError
          title="Money in & out couldn't load"
          error={error ?? toPair.error}
          onRetry={() => {
            void refetch()
            void toPair.refetch()
            // The month's failure shows in this banner too, so its retry reads the month again.
            if (selected)
              void queryClient.refetchQueries({
                queryKey: monthTransactionsQueryKey({
                  query: { month: selected.month },
                }),
              })
          }}
        />
      )}
      {summary && selected && (
        <>
          {toPair.data && (
            <TransferReview
              groups={toPair.data}
              isStale={toPair.isError}
              heading={heading}
              figures={[
                moneyInOutQueryKey({ query: { today } }),
                monthTransactionsQueryKey({
                  query: { month: selected.month },
                }),
                ambiguousTransfersQueryKey(),
              ]}
            />
          )}
          <MonthsChart
            months={months}
            totals={summary.totals}
            selected={selected.month}
            onSelect={setChosen}
          />
          <MonthFigures month={selected} />
          <MonthTransactions
            month={selected.month}
            screenFailed={screenFailed}
          />
        </>
      )}
    </div>
  )
}
