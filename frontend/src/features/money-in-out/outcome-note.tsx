import type { Ref } from "react"
import { ArrowLeftRightIcon, XIcon } from "lucide-react"

import type {
  PairedSideResponse,
  PairedTransferResponse,
} from "@/api/generated"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { dayName } from "./months"

/** What the user says of two that fit each other, as the note then starts. */
export type Verdict = "Paired" | "Not a transfer"

/** What the user's last answer did: to the two it was about, and what njord then paired itself. */
export type Outcome = PairedTransferResponse & {
  verdict: Verdict
  thenPaired: PairedTransferResponse[]
}

const named = ({ account, date }: PairedSideResponse) =>
  `${account.name}, ${dayName(date)}`

const pairOf = ({ out, into }: PairedTransferResponse) =>
  `${named(out)} → ${named(into)}`

/**
 * Says what the last answer did, since those it paired are gone from what is left to pair. With
 * [onDismiss] it has a button that does it.
 */
export function OutcomeNote({
  outcome,
  onDismiss,
  ref,
}: {
  outcome: Outcome
  onDismiss?: () => void
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div
      ref={ref}
      role="status"
      tabIndex={-1}
      className={cn(
        "relative flex flex-col gap-2 rounded-lg bg-muted p-3 text-body wrap-anywhere",
        onDismiss && "pr-12"
      )}
    >
      <p>
        <span className="text-label">{outcome.verdict}:</span> {pairOf(outcome)}
      </p>
      {/* By place: two can read the same, and the lines hold no state. */}
      {outcome.thenPaired.map((pair, line) => (
        <p key={line} className="flex gap-2">
          <ArrowLeftRightIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            That left only one match, so njord paired it: {pairOf(pair)}. Wrong?
            Unpair it from its row, if the Month list has its month.
          </span>
        </p>
      ))}
      {onDismiss && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute top-2 right-2"
          onClick={onDismiss}
        >
          <XIcon />
          <span className="sr-only">Dismiss</span>
        </Button>
      )}
    </div>
  )
}
