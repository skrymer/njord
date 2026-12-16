import { useId, useState } from "react"
import {
  type UseMutationResult,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { CircleCheckIcon, FileUpIcon } from "lucide-react"

import type {
  Account,
  CreateAccountData,
  Import,
  ImportFileData,
  Options,
} from "@/api/generated"
import {
  createAccountMutation,
  importFileMutation,
  listAccountsOptions,
  listAccountsQueryKey,
  listImportsQueryKey,
} from "@/api/generated/@tanstack/react-query.gen"
import { LoadError } from "@/components/load-error"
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
      {/* Wrapped, not cut short: the sentence names the file and the Account, and both must read whole. */}
      <AlertDescription className="wrap-anywhere">
        {outcome.fileName}: {outcome.added}{" "}
        {outcome.added === 1 ? "row" : "rows"} added to {outcome.account.name}
      </AlertDescription>
    </Alert>
  )
}

/** A failed mutation's banner, with the backend's reason and a Retry that sends the same request again. */
function MutationError<TVariables>({
  mutation,
  title,
}: {
  mutation: UseMutationResult<unknown, unknown, TVariables>
  title: string
}) {
  return (
    <LoadError
      title={title}
      error={mutation.error}
      onRetry={() => mutation.mutate(mutation.variables as TVariables)}
    />
  )
}

/**
 * The dialog's one banner: of a failed import, Accounts that can't load and a failed Create account,
 * the one that failed last. A mutation's state records when it was sent, not when it failed, so
 * the caller stamps that.
 */
function LatestFailure({
  importFile,
  importFailedAt,
  accountsQuery,
  createAccount,
  createFailedAt,
}: {
  importFile: UseMutationResult<Import, Error, Options<ImportFileData>>
  importFailedAt: number
  accountsQuery: UseQueryResult<unknown>
  createAccount: UseMutationResult<Account, Error, Options<CreateAccountData>>
  createFailedAt: number
}) {
  const failures = [
    importFile.isError && {
      at: importFailedAt,
      banner: (
        <MutationError
          mutation={importFile}
          // The file that failed, not the field's: the user may have changed it since. The dialog
          // only ever sends a File, which the client types as a Blob.
          title={`${(importFile.variables.body?.file as File).name} wasn't imported`}
        />
      ),
    },
    accountsQuery.isError && {
      at: accountsQuery.errorUpdatedAt,
      banner: (
        <LoadError
          title="The Accounts couldn't load"
          onRetry={() => void accountsQuery.refetch()}
        />
      ),
    },
    createAccount.isError && {
      at: createFailedAt,
      banner: (
        <MutationError
          mutation={createAccount}
          title={`${createAccount.variables.body.name} wasn't created`}
        />
      ),
    },
  ].filter((failure) => failure !== false)
  return failures.reduce<(typeof failures)[number] | undefined>(
    (latest, failure) => (latest && latest.at > failure.at ? latest : failure),
    undefined
  )?.banner
}

/** The Account select's value for "New account…", which no Account id can take. */
const NEW_ACCOUNT = "new"

function NewAccountFields({
  onCreate,
  creating,
}: {
  onCreate: (name: string) => void
  creating: boolean
}) {
  const [name, setName] = useState("")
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
        disabled={!name.trim() || creating}
        onClick={() => onCreate(name.trim())}
      >
        Create account
      </Button>
    </FieldGroup>
  )
}

function ImportForm() {
  const [file, setFile] = useState<File>()
  const [accountId, setAccountId] = useState("")
  const accountsQuery = useQuery(listAccountsOptions())
  const queryClient = useQueryClient()
  const [importFailedAt, setImportFailedAt] = useState(0)
  const importFile = useMutation({
    ...importFileMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: listImportsQueryKey() }),
    onError: () => setImportFailedAt(Date.now()),
  })
  const [createFailedAt, setCreateFailedAt] = useState(0)
  const [created, setCreated] = useState<Account[]>([])
  // Here, not in the New account fields, so its failure shows in the dialog's one banner.
  const createAccount = useMutation({
    ...createAccountMutation(),
    onError: () => setCreateFailedAt(Date.now()),
    // Not awaited: the create has succeeded whether or not the Accounts can be read again.
    onSuccess: (account) => {
      setCreated((earlier) => [...earlier, account])
      setAccountId(String(account.id))
      void queryClient.invalidateQueries({ queryKey: listAccountsQueryKey() })
    },
  })
  const { data: listed = [] } = accountsQuery
  // Each Account created here is offered from the create's own answer until the Accounts list it,
  // so a failed re-read neither drops it nor stands in for a list the backend never sent.
  const accounts = [
    ...listed,
    ...created.filter((account) => !listed.some(({ id }) => id === account.id)),
  ]
  // The chosen Account, if the select names one: "New account…" names none until it is created.
  const account = accounts.find(({ id }) => String(id) === accountId)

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
      <LatestFailure
        importFile={importFile}
        accountsQuery={accountsQuery}
        importFailedAt={importFailedAt}
        createAccount={createAccount}
        createFailedAt={createFailedAt}
      />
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
            onCreate={(name) =>
              createAccount.mutate({
                body: { name, institution: "COMMBANK" },
              })
            }
            creating={createAccount.isPending}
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
