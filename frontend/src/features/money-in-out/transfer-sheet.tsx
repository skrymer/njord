import { useState } from "react"

import type {
  MonthTransactionResponse,
  TransferResponse,
} from "@/api/generated"
import { unpairTransferMutation } from "@/api/generated/@tanstack/react-query.gen"
import { MutationError, refusedAgain } from "@/components/mutation-error"
import { Button } from "@/components/ui/button"
import { SheetFooter } from "@/components/ui/sheet"
import { useDialogMutation } from "@/hooks/use-dialog-mutation"
import { useRereadAll } from "@/hooks/use-reread-all"

import { RowSheet, Side } from "./row-sheet"
import { outAndInto } from "./sides"

/**
 * A paired Transfer's sheet, opened from the row of [transaction], one of its sides, the other being
 * [transfer]. It shows the Transfer it was opened on until it is closed, whatever that row becomes
 * meanwhile.
 */
export function TransferSheet({
  transaction,
  transfer,
  onClosed,
}: {
  transaction: MonthTransactionResponse
  transfer: TransferResponse
  onClosed: () => void
}) {
  const [open, setOpen] = useState(true)
  const unpair = useDialogMutation({
    ...unpairTransferMutation(),
    onSuccess: () => setOpen(false),
    // After a failure too: it may be unpaired all the same, elsewhere or with its answer lost.
    onSettled: useRereadAll(),
  })
  const [out, into] = outAndInto(transaction, transfer)
  return (
    <RowSheet
      title="Transfer"
      description="Money moved between your own Accounts, so it counts as neither in nor out."
      open={open}
      isPending={unpair.isPending}
      onOpenChange={setOpen}
      onClosed={onClosed}
    >
      {unpair.isError && (
        <div className="px-4">
          <MutationError
            mutation={unpair}
            title="The Transfer wasn't unpaired"
          />
        </div>
      )}
      <ul className="flex flex-col divide-y px-4">
        <Side side={out} />
        <Side side={into} />
      </ul>
      {/* Refused, it was unpaired elsewhere, so there is nothing left to unpair. */}
      {!refusedAgain(unpair.error) && (
        <SheetFooter>
          <p className="text-caption text-muted-foreground">
            Not a transfer? Both will count as money in or out again, and njord
            won't pair these two with each other again.
          </p>
          <Button
            variant="outline"
            disabled={unpair.isPending || unpair.isSuccess}
            onClick={() =>
              unpair.mutate({ path: { outId: out.id, intoId: into.id } })
            }
          >
            Unpair
          </Button>
        </SheetFooter>
      )}
    </RowSheet>
  )
}
