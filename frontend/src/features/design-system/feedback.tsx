import * as React from "react"
import { toast } from "sonner"
import { AlertTriangleIcon, CircleCheckIcon, OctagonXIcon } from "lucide-react"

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
          <CircleCheckIcon className="text-money-in" />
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
          <span className="type-label">Importing rows</span>
          <span className="type-figure text-muted-foreground">{value}%</span>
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
          <span className="flex items-center gap-2 type-caption text-muted-foreground">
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
      use="The shape of what's loading, for longer than a blink."
    >
      <Card size="sm">
        <CardHeader>
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-36" />
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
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
        <Toasts />
        <Progressing />
        <Loading />
      </BlockGrid>
    </Section>
  )
}
