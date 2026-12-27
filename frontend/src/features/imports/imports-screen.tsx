import { useRef } from "react"
import { useQuery } from "@tanstack/react-query"
import { format } from "date-fns"
import { InfoIcon } from "lucide-react"

import type { Import } from "@/api/generated"
import {
  listAccountsOptions,
  listImportsOptions,
} from "@/api/generated/@tanstack/react-query.gen"
import { LoadError } from "@/components/load-error"
import { ImportDialog } from "./import-dialog"
import { UndoImport } from "./undo-import"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"

/** Each status' badge, and the colour of its reason; an Imported import has none, and an undone one may. */
const statusStyles: Record<
  Import["status"],
  {
    label: string
    variant: "secondary" | "warning" | "destructive" | "outline"
    reason?: string
  }
> = {
  UNDONE: {
    label: "Undone",
    variant: "outline",
    reason: "text-muted-foreground",
  },
  IMPORTED: { label: "Imported", variant: "secondary" },
  FLAGGED: { label: "Flagged", variant: "warning", reason: "text-warning" },
  REFUSED: {
    label: "Refused",
    variant: "destructive",
    reason: "text-destructive",
  },
}

function StatusBadge({ status }: { status: Import["status"] }) {
  const { label, variant } = statusStyles[status]
  return <Badge variant={variant}>{label}</Badge>
}

/** An Import's details, in a right-hand sheet its file name opens. */
function ImportDetails({ item }: { item: Import }) {
  const details = useRef<HTMLDivElement>(null)
  return (
    <Sheet>
      <SheetTrigger className="max-w-full truncate text-left hover:underline">
        {item.fileName}
      </SheetTrigger>
      <SheetContent ref={details} className="data-[side=right]:sm:max-w-md">
        {/* Right padding clear of the sheet's Close (X), which sits over the header's top-right corner. */}
        <SheetHeader className="gap-2 pr-12">
          <SheetTitle className="wrap-anywhere">{item.fileName}</SheetTitle>
          <StatusBadge status={item.status} />
        </SheetHeader>
        {item.reason && (
          <p
            className={cn(
              "px-4 wrap-anywhere",
              statusStyles[item.status].reason
            )}
          >
            {item.reason}
          </p>
        )}
        {item.undoable && (
          <SheetFooter>
            <UndoImport item={item} details={details} />
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  )
}

function ImportsTable({ imports }: { imports: Import[] }) {
  return (
    <Table aria-label="Imports">
      <TableHeader>
        <TableRow>
          <TableHead className="w-37">When</TableHead>
          <TableHead>File</TableHead>
          <TableHead className="w-31 xl:w-40">Account</TableHead>
          <TableHead className="w-14 text-right">Added</TableHead>
          <TableHead className="w-17 text-right">Skipped</TableHead>
          <TableHead className="w-27">Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {imports.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="text-figure text-muted-foreground">
              {format(new Date(item.importedAt), "d MMM yyyy, HH:mm")}
            </TableCell>
            <TableCell className="max-w-0 truncate" title={item.fileName}>
              <ImportDetails item={item} />
            </TableCell>
            <TableCell className="max-w-0" title={item.account.name}>
              <span className="line-clamp-2 wrap-anywhere whitespace-normal">
                {item.account.name}
              </span>
            </TableCell>
            <TableCell className="text-right text-figure">
              {item.added}
            </TableCell>
            <TableCell className="text-right text-figure">
              {item.skipped}
            </TableCell>
            <TableCell>
              <span className="flex items-center gap-2">
                <StatusBadge status={item.status} />
                {/* Not once undone: its reason stands for nothing the Account still holds. */}
                {item.reason && item.status !== "UNDONE" && (
                  <InfoIcon
                    role="img"
                    aria-label="Its reason is in the details"
                    className="size-4 text-muted-foreground"
                  />
                )}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** The Imports screen: every Import, newest first as the API lists them, with its outcome. */
export function ImportsScreen() {
  const { data: imports, isError, refetch } = useQuery(listImportsOptions())
  const accounts = useQuery(listAccountsOptions())
  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Only with none to show: a failed re-read, as after an Import, keeps the last ones and the sidebar's mark. */}
      {accounts.isError && !accounts.data && (
        <LoadError
          title="The Accounts couldn't load"
          onRetry={() => void accounts.refetch()}
        />
      )}
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-page-title">Imports</h1>
        <ImportDialog />
      </header>
      {isError && (
        <LoadError
          title="The Imports couldn't load"
          onRetry={() => void refetch()}
        />
      )}
      {/* A failed re-read keeps the last ones, and the details open over them. */}
      {(imports || !isError) && (
        <Card className="gap-0 py-0">
          <ImportsTable imports={imports ?? []} />
        </Card>
      )}
    </div>
  )
}
