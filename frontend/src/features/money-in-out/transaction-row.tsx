import { format, parseISO } from "date-fns"
import { ArrowLeftRightIcon } from "lucide-react"

import type { MonthTransactionResponse } from "@/api/generated"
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

/**
 * A transaction's description. When [transferWith] names a Transfer's other Account it has a
 * Transfer's label, and is the button that opens the Transfer.
 */
export function TransactionDescription({
  description,
  transferWith,
}: {
  description: string
  transferWith?: string
}) {
  return (
    // The label moves under a description it doesn't fit beside.
    <div className="flex flex-wrap items-center gap-x-2">
      {transferWith ? (
        // It has no onClick of its own: its click, by keyboard too, is the row's.
        <button
          type="button"
          aria-haspopup="dialog"
          className="max-w-full cursor-pointer truncate text-left group-hover/transfer:underline"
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

/**
 * One of the month's transactions; a paired Transfer's side is neither in nor out, and a click
 * anywhere on its row calls [onOpen].
 */
export function TransactionRow({
  transaction,
  onOpen,
}: {
  transaction: MonthTransactionResponse
  onOpen: (transaction: TransferTransaction, row: HTMLTableRowElement) => void
}) {
  const { date, description, account, amountCents, transfer } = transaction
  return (
    <TableRow
      // Takes the focus from the sheet of the Transfer it was a side of.
      tabIndex={-1}
      className={transfer ? "group/transfer cursor-pointer" : undefined}
      onClick={
        transfer
          ? ({ currentTarget }) =>
              onOpen({ ...transaction, transfer }, currentTarget)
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
