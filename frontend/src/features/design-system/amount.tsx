import { cn } from "@/lib/utils"

import type { Direction } from "./sample-data"

const dollars = new Intl.NumberFormat("en-AU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const tone: Record<Direction, string> = {
  in: "text-money-in",
  out: "text-money-out",
  transfer: "text-muted-foreground",
}

const sign: Record<Direction, string> = { in: "+", out: "−", transfer: "" }

/**
 * DESIGN.md's Amount recipe: tabular, signed, coloured by direction. A zero is muted whatever its
 * direction, and the currency sits in the column header, not on the figure.
 */
export function Amount({
  cents,
  direction,
  large,
  className,
}: {
  cents: number
  direction: Direction
  large?: boolean
  className?: string
}) {
  const zero = cents === 0
  return (
    <span
      className={cn(
        large ? "text-figure-lg" : "text-figure",
        zero ? "text-muted-foreground" : tone[direction],
        className
      )}
    >
      {zero ? "" : sign[direction]}
      {dollars.format(cents / 100)}
    </span>
  )
}
