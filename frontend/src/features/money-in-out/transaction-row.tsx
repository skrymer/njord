import { useRef } from "react"
import { format, parseISO } from "date-fns"
import { ArrowLeftRightIcon } from "lucide-react"

import type {
  MonthTransactionResponse,
  TransferResponse,
} from "@/api/generated"
import { Amount } from "@/components/amount"
import { TableCell, TableRow } from "@/components/ui/table"

import { SignedAmount } from "./signed-amount"
import type { TransferTransaction } from "./transfer-sheet"

/** Marks one side of a paired Transfer with the Account on its other side. */
function TransferLabel({ accountName }: { accountName: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 text-caption text-muted-foreground">
      <ArrowLeftRightIcon aria-hidden className="size-3 shrink-0" />
      <span className="shrink-0 whitespace-pre">Transfer · </span>
      <span className="truncate" title={accountName}>
        {accountName}
      </span>
    </span>
  )
}

/** Focuses [row], which can take the focus only until it leaves, so that a click never gives it. */
function focusRow(row: HTMLTableRowElement) {
  row.tabIndex = -1
  row.focus()
  const left = () => {
    // Another window in front takes the focus only for a while.
    if (row === document.activeElement) return
    row.removeAttribute("tabindex")
    row.removeEventListener("blur", left)
  }
  row.addEventListener("blur", left)
}

/** Gives [button]'s focus to its row when it goes, as it does once its Transfer is unpaired. */
const leaveFocusToRow = (button: HTMLButtonElement) => () => {
  const row = button.closest("tr")
  if (row && button === document.activeElement) focusRow(row)
}

/**
 * A transaction's description, with a Transfer's label when [transferWith] names its other Account.
 * Where the row it is in [opensSheet], it is a button whose click, by keyboard too, the row handles.
 */
export function TransactionDescription({
  description,
  transferWith,
  opensSheet = false,
}: {
  description: string
  transferWith?: string
  opensSheet?: boolean
}) {
  return (
    // The label moves under a description it doesn't fit beside.
    <div className="flex flex-wrap items-center gap-x-2">
      {opensSheet ? (
        <button
          ref={leaveFocusToRow}
          type="button"
          aria-haspopup="dialog"
          // A button's text can't be selected, to copy it, unless it says so.
          className="max-w-full cursor-pointer truncate text-left select-text group-hover/transfer:underline"
          title={description}
        >
          {description}
        </button>
      ) : (
        <span className="max-w-full truncate" title={description}>
          {description}
        </span>
      )}
      {transferWith && <TransferLabel accountName={transferWith} />}
    </div>
  )
}

type Point = { clientX: number; clientY: number }

/** How far a press can slip, in pixels, and still be a click and not a drag. */
const SLIP = 4

/**
 * Whether a press from [down] to [up] dragged over [row]'s text to select it, which ends in a click
 * too. A click on text selected before is no drag, though the text is still selected during it.
 */
function selectedText(row: HTMLTableRowElement, down: Point, up: Point) {
  const moved = Math.hypot(up.clientX - down.clientX, up.clientY - down.clientY)
  const selection = window.getSelection()
  return (
    moved > SLIP &&
    !!selection &&
    !selection.isCollapsed &&
    selection.containsNode(row, true)
  )
}

/** A Transfer opened from the row of [transaction], one of its sides. */
export type OpenedTransfer = {
  transaction: TransferTransaction
  /** Gives the focus back to the row once the Transfer is closed. */
  returnFocus: (outcome: { unpaired: boolean }) => void
}

/**
 * One of the month's transactions; a paired Transfer's side is neither in nor out, and a click
 * anywhere on its row calls [onOpen].
 */
export function TransactionRow({
  transaction,
  onOpen,
}: {
  transaction: MonthTransactionResponse
  onOpen: (opened: OpenedTransfer) => void
}) {
  const { date, description, account, amountCents, transfer } = transaction
  const pressedAt = useRef<Point>({ clientX: 0, clientY: 0 })
  const open = (row: HTMLTableRowElement, transfer: TransferResponse) =>
    onOpen({
      transaction: { ...transaction, transfer },
      returnFocus: ({ unpaired }) => {
        // Once unpaired, the description's button goes when the month is read again; the row stays.
        const button = unpaired ? null : row.querySelector("button")
        if (button) button.focus()
        else focusRow(row)
      },
    })
  return (
    <TableRow
      // No pointerdown comes while another button is held.
      onMouseDown={({ clientX, clientY }) => {
        pressedAt.current = { clientX, clientY }
      }}
      className={transfer ? "group/transfer cursor-pointer" : undefined}
      onClick={
        transfer
          ? (click) => {
              const row = click.currentTarget
              // By keyboard there is no press, so what is selected doesn't matter.
              const pressed = click.detail > 0
              if (pressed && selectedText(row, pressedAt.current, click)) return
              open(row, transfer)
            }
          : undefined
      }
    >
      <TableCell className="text-figure text-muted-foreground">
        {format(parseISO(date), "d MMM")}
      </TableCell>
      <TableCell className="max-w-0">
        <TransactionDescription
          description={description}
          transferWith={transfer?.account.name}
          opensSheet={!!transfer}
        />
      </TableCell>
      <TableCell className="max-w-0 truncate" title={account.name}>
        {account.name}
      </TableCell>
      <TableCell className="text-right">
        {transfer ? (
          <Amount cents={Math.abs(amountCents)} direction="transfer" />
        ) : (
          <SignedAmount cents={amountCents} />
        )}
      </TableCell>
    </TableRow>
  )
}
