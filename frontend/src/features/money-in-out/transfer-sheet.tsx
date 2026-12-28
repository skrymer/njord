import { useRef, useState } from "react"
import { format, parseISO } from "date-fns"

import type {
  MonthTransactionResponse,
  TransferResponse,
} from "@/api/generated"
import { unpairTransferMutation } from "@/api/generated/@tanstack/react-query.gen"
import { MutationError, refusedAgain } from "@/components/mutation-error"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { useDialogMutation } from "@/hooks/use-dialog-mutation"
import { useRereadAll } from "@/hooks/use-reread-all"

import { SignedAmount } from "./signed-amount"

/** One of a month's transactions that is a side of a paired Transfer. */
export type TransferTransaction = MonthTransactionResponse & {
  transfer: TransferResponse
}

/** How far apart the two presses of a double-click can be, by the common desktop default. */
const DOUBLE_CLICK_MS = 500

function Side({ side }: { side: TransferResponse }) {
  return (
    <li className="flex items-start justify-between gap-4 py-2">
      <span className="flex min-w-0 flex-col">
        <span className="wrap-anywhere">{side.description}</span>
        <span className="text-caption wrap-anywhere text-muted-foreground">
          {side.account.name} · {format(parseISO(side.date), "d MMM yyyy")}
        </span>
      </span>
      <SignedAmount cents={side.amountCents} />
    </li>
  )
}

/**
 * A paired Transfer's sheet, opened from the row of [transaction], one of its sides. It shows the
 * Transfer it was opened on until it is closed, whatever that row becomes meanwhile. [onClosed] is
 * called once it is off the screen, with whether the Transfer was unpaired, here or elsewhere.
 */
export function TransferSheet({
  transaction,
  onClosed,
}: {
  transaction: TransferTransaction
  onClosed: (outcome: { unpaired: boolean }) => void
}) {
  const [open, setOpen] = useState(true)
  const openedAt = useRef(0)
  const unpair = useDialogMutation({
    ...unpairTransferMutation(),
    onSuccess: () => setOpen(false),
    // After a failure too: it may be unpaired all the same, elsewhere or with its answer lost.
    onSettled: useRereadAll(),
  })
  // It was unpaired elsewhere, so there is nothing left to unpair.
  const refused = refusedAgain(unpair.error)
  const { transfer } = transaction
  const [out, into] =
    transaction.amountCents < 0
      ? [transaction, transfer]
      : [transfer, transaction]
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        // Not while it runs, so a failure shows here.
        if (!unpair.isPending) setOpen(next)
      }}
    >
      <SheetContent
        showCloseButton={!unpair.isPending}
        className="overflow-y-auto data-[side=right]:sm:max-w-md"
        onOpenAutoFocus={(event) => {
          // On the sheet, not on Unpair, or a held or doubled Enter on the row unpairs unread.
          event.preventDefault()
          ;(event.currentTarget as HTMLElement).focus()
          openedAt.current = event.timeStamp
        }}
        onPointerDownOutside={(event) => {
          // The second press of a double-click on the row isn't one to close the sheet.
          if (event.timeStamp - openedAt.current < DOUBLE_CLICK_MS)
            event.preventDefault()
        }}
        onCloseAutoFocus={() => {
          // Leaving the screen with the sheet open calls it too.
          if (!open) onClosed({ unpaired: unpair.isSuccess || refused })
        }}
      >
        {/* Right padding clear of the sheet's Close (X), which sits over the header's top-right corner. */}
        <SheetHeader className="gap-2 pr-12">
          <SheetTitle>Transfer</SheetTitle>
          <SheetDescription>
            Money moved between your own Accounts, so it counts as neither in
            nor out.
          </SheetDescription>
        </SheetHeader>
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
        {!refused && (
          <SheetFooter>
            <p className="text-caption text-muted-foreground">
              Not a transfer? Both will count as money in or out again, and
              njord won't pair these two with each other again.
            </p>
            <Button
              variant="outline"
              disabled={unpair.isPending || unpair.isSuccess}
              onClick={({ detail: presses }) => {
                // Nor is that press, or one more on Unpair itself, one to unpair.
                if (presses > 1) return
                unpair.mutate({ path: { outId: out.id, intoId: into.id } })
              }}
            >
              Unpair
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  )
}
