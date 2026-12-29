import * as React from "react"
import { toast } from "sonner"
import {
  AlertTriangleIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  OctagonXIcon,
} from "lucide-react"

import { LoadError } from "@/components/load-error"
import { SkeletonRows } from "@/components/skeleton-rows"

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Toaster } from "@/components/ui/sonner"
import { Spinner } from "@/components/ui/spinner"
import { OutcomeNote } from "@/features/money-in-out"

import { Block, BlockGrid, Example, Section } from "./showcase"

function Alerts() {
  return (
    <Block
      title="Alert"
      use="Something the user should act on, which stays until they do. Errors persist; success is quiet."
      wide
    >
      <div className="grid gap-3 lg:grid-cols-3">
        <Alert>
          <CircleCheckIcon className="text-success" />
          <AlertTitle>142 transactions imported</AlertTitle>
          <AlertDescription>
            From CSVData_Everyday_2026-12-12.csv.
          </AlertDescription>
        </Alert>
        <Alert>
          <AlertTriangleIcon className="text-warning" />
          <AlertTitle>3 transactions need a look</AlertTitle>
          <AlertDescription>
            They match transactions already imported.
          </AlertDescription>
          <AlertAction>
            <Button size="xs" variant="outline">
              Review
            </Button>
          </AlertAction>
        </Alert>
        <Alert variant="destructive">
          <OctagonXIcon />
          <AlertTitle>The file couldn&apos;t be read</AlertTitle>
          <AlertDescription>
            Line 14 has 3 columns; a CommBank CSV has 4. Nothing was imported.
          </AlertDescription>
        </Alert>
      </div>
    </Block>
  )
}

function ErrorBanner() {
  return (
    <Block
      title="Error banner"
      use="A request that failed: one banner at the top of the dialog or screen, saying what failed, with Retry. The form stays below it. Elsewhere, such as the sidebar, a mark with its own Retry."
      wide
    >
      <div className="grid gap-3 lg:grid-cols-3">
        <Card size="sm" className="lg:col-span-2">
          <CardHeader>
            <span className="text-section-title">Import CSV</span>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <LoadError
              title="statement.csv wasn't imported"
              onRetry={() => {}}
            />
            <div className="flex flex-col gap-2">
              <span className="text-label">CommBank CSV file</span>
              <Skeleton className="h-8 w-full" />
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-label">Account</span>
              <Skeleton className="h-8 w-full" />
            </div>
          </CardContent>
        </Card>
        <Example caption="The sidebar's mark: the screen's banner carries the message and the retry.">
          <span className="flex items-center gap-2 text-label text-muted-foreground">
            Accounts
            <CircleAlertIcon className="text-destructive" />
          </span>
        </Example>
      </div>
    </Block>
  )
}

const everyday = { id: 1, name: "Everyday", institution: "COMMBANK" } as const
const saver = { id: 2, name: "NetBank Saver", institution: "COMMBANK" } as const

function Note() {
  return (
    <Block
      title="Note"
      use="What the user's last answer did, when what it was about has left the screen. It stays until dismissed or the next answer."
      wide
    >
      <OutcomeNote
        outcome={{
          verdict: "Not a transfer",
          out: { account: everyday, date: "2026-12-10" },
          into: { account: saver, date: "2026-12-11" },
          thenPaired: [
            {
              out: { account: everyday, date: "2026-12-10" },
              into: { account: saver, date: "2026-12-12" },
            },
          ],
        }}
      />
    </Block>
  )
}

function Toasts() {
  return (
    <Block
      title="Toast"
      use="A passing confirmation the user needn't act on. Never for errors."
    >
      <Example caption="Each button raises a real toast, bottom right.">
        <Toaster position="bottom-right" />
        <Button variant="outline" onClick={() => toast("Rule saved")}>
          Plain
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast.success("Category changed", {
              description: "Woolworths 1234 Newtown → Groceries",
            })
          }
        >
          With description
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast.promise(new Promise((resolve) => setTimeout(resolve, 1500)), {
              loading: "Exporting transactions",
              success: "Export saved to Downloads",
            })
          }
        >
          Loading
        </Button>
      </Example>
    </Block>
  )
}

function Progressing() {
  const [value, setValue] = React.useState(64)
  return (
    <Block
      title="Progress and spinner"
      use="A long import in steps; a short wait in place."
    >
      <Example className="flex-col items-stretch">
        <div className="flex items-center justify-between">
          <span className="text-label">Importing rows</span>
          <span className="text-figure text-muted-foreground">{value}%</span>
        </div>
        <Progress value={value} />
        <div className="flex items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setValue((v) => (v >= 100 ? 0 : v + 12))}
          >
            Advance
          </Button>
          <span className="flex items-center gap-2 text-caption text-muted-foreground">
            <Spinner /> Matching categories
          </span>
        </div>
      </Example>
    </Block>
  )
}

function Loading() {
  return (
    <Block
      title="Skeleton"
      use="Data on its way: the shape of what will come, as one status named for it, never a blank screen or an empty table. A table loading on its own shows skeleton rows under its header."
    >
      <Card size="sm" role="status" aria-label="Loading the balance">
        <CardHeader>
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-36" />
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <SkeletonRows />
        </CardContent>
      </Card>
    </Block>
  )
}

export function Feedback() {
  return (
    <Section
      id="feedback"
      title="Feedback"
      lead="Calm by default. A problem stays on screen with what to do next; a success says it once."
    >
      <BlockGrid>
        <Alerts />
        <ErrorBanner />
        <Note />
        <Toasts />
        <Progressing />
        <Loading />
      </BlockGrid>
    </Section>
  )
}
