import * as React from "react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"

import { Amount } from "@/components/amount"
import { transactions } from "./sample-data"
import { BlockGrid, Example, Section } from "./showcase"

function Pair({
  rule,
  good,
  bad,
}: {
  rule: string
  good: React.ReactNode
  bad: React.ReactNode
}) {
  const titleId = React.useId()
  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-3">
      <h3 id={titleId} className="text-section-title">
        {rule}
      </h3>
      <div className="grid grid-cols-2 gap-3">
        <Verdict label="Do">{good}</Verdict>
        <Verdict label="Don't" bad>
          {bad}
        </Verdict>
      </div>
    </div>
  )
}

function Verdict({
  label,
  bad,
  children,
}: {
  label: string
  bad?: boolean
  children: React.ReactNode
}) {
  return (
    <Example
      className="min-h-24 gap-2"
      caption={
        <span
          className={cn(
            "text-label",
            bad ? "text-destructive" : "text-success"
          )}
        >
          {label}
        </span>
      }
    >
      {children}
    </Example>
  )
}

const figures = transactions
  .filter((row) => row.direction !== "transfer")
  .slice(0, 3)

function Column({ tabular }: { tabular: boolean }) {
  return (
    <div className="flex w-full flex-col items-end">
      {figures.map((figure) => (
        <Amount
          key={figure.id}
          cents={figure.cents}
          direction={figure.direction}
          className={
            tabular ? undefined : "[font-variant-numeric:proportional-nums]"
          }
        />
      ))}
    </div>
  )
}

export function DoDont() {
  return (
    <Section
      id="rules"
      title="Do and don't"
      lead="The rules from DESIGN.md that are easiest to break, each shown both ways."
    >
      <BlockGrid>
        <Pair
          rule="One accent button per view."
          good={
            <>
              <Button>Import CSV</Button>
              <Button variant="outline">Cancel</Button>
            </>
          }
          bad={
            <>
              <Button>Import CSV</Button>
              <Button>Cancel</Button>
            </>
          }
        />
        <Pair
          rule="Colour the amount, never the row."
          good={
            <div className="flex w-full justify-between text-body">
              Woolworths <Amount cents={18_745} direction="out" />
            </div>
          }
          bad={
            <div className="flex w-full justify-between rounded-md bg-money-out/15 px-2 py-1 text-body text-money-out">
              Woolworths <span className="text-figure">−187.45</span>
            </div>
          }
        />
        <Pair
          rule="Line amounts up on tabular figures."
          good={<Column tabular />}
          bad={<Column tabular={false} />}
        />
        <Pair
          rule="Separate with hairlines, not shadows."
          good={<Card className="w-full p-3 text-caption">Money in</Card>}
          bad={
            <Card className="w-full p-3 text-caption shadow-lg ring-0">
              Money in
            </Card>
          }
        />
      </BlockGrid>
    </Section>
  )
}
