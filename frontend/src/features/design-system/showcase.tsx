import * as React from "react"

import { cn } from "@/lib/utils"

/** A top-level band of the design page, reachable from the header's anchors by its id. */
export function Section({
  id,
  title,
  lead,
  children,
  className,
}: {
  id: string
  title: string
  lead: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(
        "scroll-mt-14 border-t bg-background py-10 text-foreground",
        className
      )}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-8">
        <header className="flex flex-col gap-1">
          <h2 id={`${id}-title`} className="type-page-title">
            {title}
          </h2>
          <p className="max-w-2xl type-body text-muted-foreground">{lead}</p>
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
        <h3 className="type-section-title">{title}</h3>
        <p className="type-caption text-muted-foreground">{use}</p>
      </div>
      {children}
    </div>
  )
}

/** A framed example on the card surface, captioned with what it shows. */
export function Example({
  caption,
  children,
  className,
}: {
  caption?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <div
        className={cn(
          "flex flex-wrap items-center gap-3 rounded-xl bg-card p-4 text-card-foreground ring-1 ring-foreground/10",
          className
        )}
      >
        {children}
      </div>
      {caption && (
        <figcaption className="type-caption text-muted-foreground">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}

/** The two-column grid blocks sit in. */
export function BlockGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-10 lg:grid-cols-2">{children}</div>
}
