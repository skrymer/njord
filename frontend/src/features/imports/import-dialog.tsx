import { useId, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CircleCheckIcon, FileUpIcon } from "lucide-react"

import type { Account, Import } from "@/api/generated"
import {
  createAccountMutation,
  importFileMutation,
  listAccountsOptions,
  listAccountsQueryKey,
  listImportsQueryKey,
} from "@/api/generated/@tanstack/react-query.gen"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

function Outcome({ outcome }: { outcome: Import }) {
  const titleId = useId()
  return (
    <Alert role="status" aria-labelledby={titleId}>
      <CircleCheckIcon className="text-success" />
      <AlertTitle id={titleId}>Imported</AlertTitle>
      <AlertDescription>
        {outcome.fileName}: {outcome.added} rows added to {outcome.account.name}
      </AlertDescription>
    </Alert>
  )
}

/** The Account select's value for "New account…", which no Account id can take. */
const NEW_ACCOUNT = "new"

function NewAccountFields({
  onCreated,
}: {
  onCreated: (account: Account) => void
}) {
  const [name, setName] = useState("")
  const queryClient = useQueryClient()
  const createAccount = useMutation({
    ...createAccountMutation(),
    onSuccess: async (account) => {
      await queryClient.invalidateQueries({ queryKey: listAccountsQueryKey() })
      onCreated(account)
    },
  })
  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="new-account-name">Name</FieldLabel>
        <Input
          id="new-account-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="new-account-institution">Institution</FieldLabel>
        <Select value="COMMBANK">
          <SelectTrigger id="new-account-institution">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="COMMBANK">CommBank</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <Button
        type="button"
        variant="outline"
        disabled={!name.trim() || createAccount.isPending}
        onClick={() =>
          createAccount.mutate({
            body: { name: name.trim(), institution: "COMMBANK" },
          })
        }
      >
        Create account
      </Button>
    </FieldGroup>
  )
}

function ImportForm() {
  const [file, setFile] = useState<File>()
  const [accountId, setAccountId] = useState("")
  const { data: accounts = [] } = useQuery(listAccountsOptions())
  // The chosen Account, if the select names one: "New account…" names none until it is created.
  const account = accounts.find(({ id }) => String(id) === accountId)
  const queryClient = useQueryClient()
  const importFile = useMutation({
    ...importFileMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: listImportsQueryKey() }),
  })

  if (importFile.data) {
    return <Outcome outcome={importFile.data} />
  }
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (file && account) {
          importFile.mutate({
            path: { accountId: account.id },
            body: { file },
          })
        }
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="import-file">CommBank CSV file</FieldLabel>
          <Input
            id="import-file"
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => setFile(event.target.files?.[0])}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="import-account">Account</FieldLabel>
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger id="import-account">
              <SelectValue placeholder="Choose an Account" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((account) => (
                <SelectItem key={account.id} value={String(account.id)}>
                  {account.name}
                </SelectItem>
              ))}
              <SelectItem value={NEW_ACCOUNT}>New account…</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        {accountId === NEW_ACCOUNT && (
          <NewAccountFields
            onCreated={(account) => setAccountId(String(account.id))}
          />
        )}
      </FieldGroup>
      <DialogFooter>
        <Button
          type="submit"
          disabled={!file || !account || importFile.isPending}
        >
          Import
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Import CSV: the view's one primary action, a dialog that imports a file into an Account and shows the outcome. */
export function ImportDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>
          <FileUpIcon data-icon="inline-start" />
          Import CSV
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import CSV</DialogTitle>
        </DialogHeader>
        <ImportForm />
      </DialogContent>
    </Dialog>
  )
}
