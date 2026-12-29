import { useState } from "react"

import type {
  MonthTransactionResponse,
  TransferResponse,
} from "@/api/generated"
import { pairTransferMutation } from "@/api/generated/@tanstack/react-query.gen"
import { MutationError, refusedAgain } from "@/components/mutation-error"
import { Button } from "@/components/ui/button"
import { useDialogMutation } from "@/hooks/use-dialog-mutation"
import { useRereadAll } from "@/hooks/use-reread-all"

import { OutcomeNote } from "./outcome-note"
import { RowSheet, Side } from "./row-sheet"
import { outAndInto } from "./sides"

/**
 * The rejected matches of [transaction], opened from its row, to pair after all. It shows those it
 * was opened on until it is closed, whatever that row becomes meanwhile.
 */
export function RejectedMatchSheet({
  transaction,
  onClosed,
}: {
  transaction: MonthTransactionResponse
  onClosed: () => void
}) {
  const [open, setOpen] = useState(true)
  const pair = useDialogMutation({
    ...pairTransferMutation(),
    // It stays to say what njord then paired itself, which leaves the totals too.
    onSuccess: ({ thenPaired }) => {
      if (thenPaired.length === 0) setOpen(false)
    },
    onSettled: useRereadAll(),
  })
  const pairWith = (match: TransferResponse) => {
    const [out, into] = outAndInto(transaction, match)
    pair.mutate({ path: { outId: out.id, intoId: into.id } })
  }
  /** Whether the last pairing sent was with [match]. */
  const wasSentWith = ({ id }: TransferResponse) =>
    pair.variables?.path.outId === id || pair.variables?.path.intoId === id
  const paired = transaction.rejectedMatches.find(wasSentWith)
  // Not when it paired none: the sheet is on its way out, and changes no more.
  if (paired && pair.data?.thenPaired.length) {
    const [out, into] = outAndInto(transaction, paired)
    return (
      <RowSheet
        title="Paired"
        description="These two are a transfer now, so neither counts as money in or out."
        open={open}
        isPending={false}
        onOpenChange={setOpen}
        onClosed={onClosed}
      >
        <div className="px-4">
          <OutcomeNote
            outcome={{ verdict: "Paired", out, into, ...pair.data }}
          />
        </div>
      </RowSheet>
    )
  }
  return (
    <RowSheet
      title="Not a transfer"
      description="You said these aren't a transfer, so both count as money in or out, and njord doesn't suggest them any more."
      open={open}
      isPending={pair.isPending}
      onOpenChange={setOpen}
      onClosed={onClosed}
    >
      {pair.isError && (
        <div className="px-4">
          <MutationError mutation={pair} title="The two weren't paired" />
        </div>
      )}
      <ul className="flex flex-col divide-y px-4">
        <Side side={transaction} />
        {transaction.rejectedMatches.map((match) => (
          <Side key={match.id} side={match}>
            {/* Refused, one of them was paired elsewhere, so the two are no match to pair. */}
            {!(refusedAgain(pair.error) && wasSentWith(match)) && (
              <Button
                variant="outline"
                size="sm"
                disabled={pair.isPending || pair.isSuccess}
                onClick={() => pairWith(match)}
              >
                Pair
              </Button>
            )}
          </Side>
        ))}
      </ul>
    </RowSheet>
  )
}
