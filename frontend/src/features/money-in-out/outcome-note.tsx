import type { Ref } from "react"
import { format, parseISO } from "date-fns"
import { ArrowLeftRightIcon, XIcon } from "lucide-react"

import type {
  PairedSideResponse,
  PairedTransferResponse,
} from "@/api/generated"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** What the user says of two that fit each other, as the note then starts. */
export type Verdict = "Paired" | "Not a transfer"

/** What the user's last answer did: to the two it was about, and what njord then paired itself. */
export type Outcome = PairedTransferResponse & {
  verdict: Verdict
  thenPaired: PairedTransferResponse[]
}

const named = ({ account, date }: PairedSideResponse) =>
  `${account.name}, ${format(parseISO(date), "d MMM yyyy")}`

const pairOf = ({ out, into }: PairedTransferResponse) =>
  `${named(out)} → ${named(into)}`

/**
 * Says what the last answer did, as the transactions it was about are gone from the review. With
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
      {outcome.thenPaired.map((pair) => (
        <p key={pairOf(pair)} className="flex gap-2">
          <ArrowLeftRightIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            That left only one match, so njord paired it: {pairOf(pair)}. Wrong?
            Unpair it from its row.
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
