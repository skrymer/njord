import { useQuery } from "@tanstack/react-query"
import { format } from "date-fns"

import type { Import } from "@/api/generated"
import {
  listAccountsOptions,
  listImportsOptions,
} from "@/api/generated/@tanstack/react-query.gen"
import { LoadError } from "@/components/load-error"
import { ImportDialog } from "./import-dialog"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const statusLabels: Record<Import["status"], string> = { IMPORTED: "Imported" }

function ImportsTable({ imports }: { imports: Import[] }) {
  return (
    <Table aria-label="Imports">
      <TableHeader>
        <TableRow>
          <TableHead className="w-40">When</TableHead>
          <TableHead>File</TableHead>
          <TableHead className="w-40">Account</TableHead>
          <TableHead className="w-20 text-right">Added</TableHead>
          <TableHead className="w-28">Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {imports.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="text-figure text-muted-foreground">
              {format(new Date(item.importedAt), "d MMM yyyy, HH:mm")}
            </TableCell>
            <TableCell className="max-w-0 truncate" title={item.fileName}>
              {item.fileName}
            </TableCell>
            <TableCell className="max-w-0 truncate" title={item.account.name}>
              {item.account.name}
            </TableCell>
            <TableCell className="text-right text-figure">
              {item.added}
            </TableCell>
            <TableCell>
              <Badge variant="secondary">{statusLabels[item.status]}</Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** The Imports screen: every Import, newest first as the API lists them, with its outcome. */
export function ImportsScreen() {
  const {
    data: imports = [],
    isError,
    refetch,
  } = useQuery(listImportsOptions())
  const accounts = useQuery(listAccountsOptions())
  return (
    <div className="flex flex-col gap-6 p-6">
      {accounts.isError && (
        <LoadError
          title="The Accounts couldn't load"
          onRetry={() => void accounts.refetch()}
        />
      )}
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-page-title">Imports</h1>
        <ImportDialog />
      </header>
      {isError ? (
        <LoadError
          title="The Imports couldn't load"
          onRetry={() => void refetch()}
        />
      ) : (
        <Card className="gap-0 py-0">
          <ImportsTable imports={imports} />
        </Card>
      )}
    </div>
  )
}
