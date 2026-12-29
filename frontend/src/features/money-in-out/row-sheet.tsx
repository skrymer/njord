import { type ComponentProps, type ReactNode, useRef } from "react"
import { format, parseISO } from "date-fns"

import type { TransferResponse } from "@/api/generated"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

import { SignedAmount } from "./signed-amount"

/** How far apart the two presses of a double-click can be, by the common desktop default. */
const DOUBLE_CLICK_MS = 500

/**
 * A sheet opened from a row by any click on it, so also by a double-click, whose second press
 * neither closes it nor presses a [SheetAction] in it. [onClosed] is called once it is off the
 * screen. While [isPending], it can't be closed, so a failure shows in it.
 */
export function RowSheet({
  title,
  description,
  wide = false,
  open,
  isPending,
  onOpenChange,
  onClosed,
  children,
}: {
  title: string
  description: string
  /** Room for two columns of transactions. */
  wide?: boolean
  open: boolean
  isPending: boolean
  onOpenChange: (open: boolean) => void
  onClosed: () => void
  children: ReactNode
}) {
  const openedAt = useRef(0)
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next)
      }}
    >
      <SheetContent
        showCloseButton={!isPending}
        className={cn(
          "overflow-y-auto",
          wide
            ? "data-[side=right]:sm:max-w-2xl"
            : "data-[side=right]:sm:max-w-md"
        )}
        onOpenAutoFocus={(event) => {
          // On the sheet, not on its button, or a held or doubled Enter on the row presses it unread.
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
          if (!open) onClosed()
        }}
      >
        {/* Right padding clear of the sheet's Close (X), which sits over the header's top-right corner. */}
        <SheetHeader className="gap-2 pr-12">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  )
}

/** A [RowSheet]'s button, which a double-click, on the row or on itself, presses once at most. */
export function SheetAction({
  onPress,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick"> & { onPress: () => void }) {
  return (
    <Button
      variant="outline"
      onClick={({ detail: presses }) => {
        if (presses <= 1) onPress()
      }}
      {...props}
    />
  )
}

/** One transaction of a Transfer or of a match, its texts wrapping whole, over what is done with it. */
export function Side({
  side,
  children,
}: {
  side: TransferResponse
  children?: ReactNode
}) {
  return (
    <li className="flex flex-col items-start gap-2 py-2">
      <span className="flex w-full items-start justify-between gap-4">
        <span className="flex min-w-0 flex-col">
          <span className="wrap-anywhere">{side.description}</span>
          <span className="text-caption wrap-anywhere text-muted-foreground">
            {side.account.name} · {format(parseISO(side.date), "d MMM yyyy")}
          </span>
        </span>
        <SignedAmount cents={side.amountCents} />
      </span>
      {children}
    </li>
  )
}
