import { Amount } from "@/components/amount"

/** A signed amount as its size and direction: below zero is out. */
export function SignedAmount({
  cents,
  large,
}: {
  cents: number
  large?: boolean
}) {
  return (
    <Amount
      cents={Math.abs(cents)}
      direction={cents < 0 ? "out" : "in"}
      large={large}
    />
  )
}
