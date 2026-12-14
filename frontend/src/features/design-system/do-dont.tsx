import * as React from "react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"

import { Amount } from "./amount"
import { BlockGrid, Section } from "./showcase"

function Pair({
  rule,
  good,
  bad,
}: {
  rule: string
  good: React.ReactNode
  bad: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="type-section-title">{rule}</h3>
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
    <figure className="flex flex-col gap-2">
      <div className="flex min-h-24 flex-wrap items-center gap-2 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        {children}
      </div>
      <figcaption
        className={cn("type-label", bad ? "text-destructive" : "text-money-in")}
      >
        {label}
      </figcaption>
    </figure>
  )
}

const figures = [
  { cents: 18_745, direction: "out" },
  { cents: 642_118, direction: "in" },
  { cents: 5_000, direction: "out" },
] as const

function Column({ tabular }: { tabular: boolean }) {
  return (
    <div className="flex w-full flex-col items-end">
      {figures.map((figure) => (
        <Amount
          key={figure.cents}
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
            <div className="flex w-full justify-between type-body">
              Woolworths <Amount cents={18_745} direction="out" />
            </div>
          }
          bad={
            <div className="flex w-full justify-between rounded-md bg-money-out/15 px-2 py-1 type-body text-money-out">
              Woolworths <span className="type-figure">−187.45</span>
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
          good={<Card className="w-full p-3 type-caption">Money in</Card>}
          bad={
            <Card className="w-full p-3 type-caption shadow-lg ring-0">
              Money in
            </Card>
          }
        />
      </BlockGrid>
    </Section>
  )
}
