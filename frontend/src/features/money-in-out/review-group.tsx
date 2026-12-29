import { useId, useState } from "react"
import { format, parseISO } from "date-fns"

import type {
  AmbiguousTransfersResponse,
  UnpairedTransactionResponse,
} from "@/api/generated"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import type { Verdict } from "./outcome-note"

/** The user's [verdict] on two that fit each other. */
export type Answer = {
  verdict: Verdict
  out: UnpairedTransactionResponse
  into: UnpairedTransactionResponse
}

const dollars = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
})

/**
 * The transactions on one side of a group, to choose one of, or none by pressing the [chosen] one
 * again. Those that don't fit the one chosen on the [other] side can't be.
 */
function ChoiceOf({
  title,
  transactions,
  chosen,
  other,
  onChoose,
}: {
  title: string
  transactions: UnpairedTransactionResponse[]
  chosen?: UnpairedTransactionResponse
  other?: UnpairedTransactionResponse
  onChoose: (transaction?: UnpairedTransactionResponse) => void
}) {
  const titleId = useId()
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className="flex min-w-0 flex-1 flex-col gap-2"
    >
      <p id={titleId} className="text-label text-muted-foreground">
        {title}
      </p>
      {transactions.map((transaction) => {
        const { id, account, date, description } = transaction
        const isChosen = transaction === chosen
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isChosen}
            disabled={other && !other.candidateIds.includes(id)}
            onClick={({ detail: presses }) => {
              // A double-click's second press would clear what its first chose.
              if (presses <= 1) onChoose(isChosen ? undefined : transaction)
            }}
            className={cn(
              "flex cursor-pointer flex-col rounded-lg border p-3 text-left hover:bg-muted disabled:pointer-events-none disabled:opacity-50",
              isChosen && "border-primary bg-primary/5"
            )}
          >
            <span className="text-label wrap-anywhere">
              {account.name} · {format(parseISO(date), "d MMM yyyy")}
            </span>
            <span className="text-caption wrap-anywhere text-muted-foreground">
              {description}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** One amount that could be Transfers in more than one way: its money out beside its money in. */
export function ReviewGroup({
  group,
  onAnswer,
}: {
  group: AmbiguousTransfersResponse
  onAnswer: (answer: Answer) => void
}) {
  const amountId = useId()
  const [out, setOut] = useState<UnpairedTransactionResponse>()
  const [into, setInto] = useState<UnpairedTransactionResponse>()
  const areChosen = out !== undefined && into !== undefined
  const answerAs = (verdict: Verdict) => {
    if (out && into) onAnswer({ verdict, out, into })
  }
  return (
    <section
      aria-labelledby={amountId}
      className="flex flex-col gap-3 border-t pt-4"
    >
      <h3 id={amountId} className="text-section-title">
        {dollars.format(group.amountCents / 100)}
      </h3>
      <div className="flex gap-4">
        <ChoiceOf
          title="Money out"
          transactions={group.outs}
          chosen={out}
          other={into}
          onChoose={setOut}
        />
        <ChoiceOf
          title="Money in"
          transactions={group.intos}
          chosen={into}
          other={out}
          onChoose={setInto}
        />
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          disabled={!areChosen}
          onClick={() => answerAs("Paired")}
        >
          Pair
        </Button>
        <Button
          variant="ghost"
          disabled={!areChosen}
          onClick={() => answerAs("Not a transfer")}
        >
          Not a transfer
        </Button>
        <span className="text-caption text-muted-foreground">
          {areChosen
            ? "Not a transfer can leave one match, which njord then pairs."
            : "Choose one on each side."}
        </span>
      </div>
    </section>
  )
}
