import * as React from "react"

import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"

/** A top-level band of the design page, reachable from the header's anchors by its id. */
export function Section({
  id,
  title,
  lead,
  children,
}: {
  id: string
  title: string
  lead: string
  children: React.ReactNode
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-14 border-t bg-background py-10 text-foreground"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-8">
        <header className="flex flex-col gap-1">
          <h2 id={`${id}-title`} className="text-page-title">
            {title}
          </h2>
          <p className="max-w-2xl text-body text-muted-foreground">{lead}</p>
        </header>
        {children}
      </div>
    </section>
  )
}

/** One component or foundation inside a section: its name, when to use it, then the examples. */
export function Block({
  title,
  use,
  children,
  wide,
}: {
  title: string
  use: string
  children: React.ReactNode
  wide?: boolean
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-3", wide && "col-span-full")}>
      <div className="flex flex-col gap-0.5">
        <h3 className="text-section-title">{title}</h3>
        <p className="text-caption text-muted-foreground">{use}</p>
      </div>
      {children}
    </div>
  )
}

/** An example on a card, captioned with what it shows. */
export function Example({
  caption,
  children,
  className,
}: {
  caption?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <Card
        className={cn("flex-row flex-wrap items-center gap-3 p-4", className)}
      >
        {children}
      </Card>
      {caption && (
        <figcaption className="text-caption text-muted-foreground">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}

/** A card frame with no padding, for a shell or screen that brings its own. */
export function Frame({
  children,
  className,
  label,
}: {
  children: React.ReactNode
  className?: string
  /** What tells it from the frames beside it, for a screen reader. */
  label?: string
}) {
  return (
    <Card
      role={label ? "group" : undefined}
      aria-label={label}
      className={cn("gap-0 py-0", className)}
    >
      {children}
    </Card>
  )
}

/** The two-column grid blocks sit in. */
export function BlockGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-10 lg:grid-cols-2">{children}</div>
}
