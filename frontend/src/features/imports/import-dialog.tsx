import { useId, useRef, useState } from "react"
import {
  type UseMutationOptions,
  type UseMutationResult,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { CircleCheckIcon, CircleXIcon, FileUpIcon } from "lucide-react"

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
  moneyInOutQueryKey,
  monthTransactionsQueryKey,
} from "@/api/generated/@tanstack/react-query.gen"
import { LoadError } from "@/components/load-error"

/**
 * The queries an Import changes: the Imports and every read of transactions, whatever its
 * parameters, and nothing else. Their ids come from the generated keys; the placeholders only
 * satisfy the key's type.
 */
function changedByImport() {
  return [
    listImportsQueryKey(),
    moneyInOutQueryKey({ query: { today: "" } }),
    monthTransactionsQueryKey({ query: { month: "" } }),
  ].map(([key]) => key._id)
}
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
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

/** The one Institution an Account can be at, which the New account form shows and creates the Account at. */
const INSTITUTION: Account["institution"] = "COMMBANK"

/** A file the backend refused: an outcome, not a failed request, so it says why rather than offering a Retry. */
function RefusedOutcome({
  outcome,
  onChooseAnother,
}: {
  outcome: Import
  onChooseAnother: () => void
}) {
  const titleId = useId()
  return (
    <Alert role="status" aria-labelledby={titleId}>
      <CircleXIcon className="text-destructive" />
      <AlertTitle id={titleId}>Refused</AlertTitle>
      {/* The buttons sit in the text's column: as the Alert's own children, they'd widen its icon column. */}
      <AlertDescription className="wrap-anywhere">
        <p className="text-destructive">{outcome.reason}</p>
        <p>Nothing was added to {outcome.account.name}</p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onChooseAnother}>
            Choose another file
          </Button>
          <DialogClose asChild>
            <Button type="button">Close</Button>
          </DialogClose>
        </div>
      </AlertDescription>
    </Alert>
  )
}

function Outcome({
  outcome,
  onChooseAnother,
}: {
  outcome: Import
  onChooseAnother: () => void
}) {
  const titleId = useId()
  if (outcome.status === "REFUSED") {
    return (
      <RefusedOutcome outcome={outcome} onChooseAnother={onChooseAnother} />
    )
  }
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

/**
 * A failed mutation's banner, with the backend's reason and a Retry that sends the same request again,
 * unless the request was too large (413), which the same request always is.
 */
function MutationError<TVariables>({
  mutation,
  title,
}: {
  mutation: UseMutationResult<unknown, unknown, TVariables>
  title: string
}) {
  const tooLarge =
    typeof mutation.error === "object" &&
    mutation.error !== null &&
    "status" in mutation.error &&
    mutation.error.status === 413
  return (
    <LoadError
      title={title}
      error={mutation.error}
      onRetry={
        tooLarge
          ? undefined
          : () => mutation.mutate(mutation.variables as TVariables)
      }
    />
  )
}

/** A mutation, with when it last failed: its own state records when it was sent, not when it failed. */
type StampedMutation<TData, TVariables> = UseMutationResult<
  TData,
  Error,
  TVariables
> & { failedAt: number }

/**
 * A dialog's mutation: it sends one request at a time, ignoring a send while one is in flight, and
 * records when it last failed. It takes no onError or onSettled, since those are its own.
 */
function useDialogMutation<TData, TVariables>(
  options: Omit<
    UseMutationOptions<TData, Error, TVariables>,
    "onError" | "onSettled"
  >
): StampedMutation<TData, TVariables> {
  const [failedAt, setFailedAt] = useState(0)
  // Read at the send, not from the render: a double-click's second press lands before isPending
  // disables the button.
  const sending = useRef(false)
  const mutation = useMutation({
    ...options,
    onError: () => setFailedAt(Date.now()),
    onSettled: () => (sending.current = false),
  })
  const mutate: typeof mutation.mutate = (...args) => {
    if (sending.current) return
    sending.current = true
    mutation.mutate(...args)
  }
  return { ...mutation, mutate, failedAt }
}

/**
 * The dialog's one banner: of a failed import, Accounts that can't load and a failed Create account,
 * the one that failed last.
 */
function LatestFailure({
  importFile,
  accountsQuery,
  createAccount,
}: {
  importFile: StampedMutation<Import, Options<ImportFileData>>
  accountsQuery: UseQueryResult<unknown>
  createAccount: StampedMutation<Account, Options<CreateAccountData>>
}) {
  const failures = [
    importFile.isError && {
      at: importFile.failedAt,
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
      at: createAccount.failedAt,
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
        <Select value={INSTITUTION}>
          <SelectTrigger id="new-account-institution">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={INSTITUTION}>CommBank</SelectItem>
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
  const importFile = useDialogMutation({
    ...importFileMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({
        predicate: ({ queryKey }) =>
          changedByImport().some(
            (id) => (queryKey[0] as { _id?: string })._id === id
          ),
      }),
  })
  const [created, setCreated] = useState<Account[]>([])
  // Whether a create's success may choose its Account: not once the user has used the select since
  // sending it, even to come back to New account….
  const choosesCreated = useRef(false)
  // Here, not in the New account fields, so its failure shows in the dialog's one banner.
  const createAccount = useDialogMutation({
    ...createAccountMutation(),
    // Not awaited: the create has succeeded whether or not the Accounts can be read again.
    onSuccess: (account) => {
      setCreated((earlier) => [...earlier, account])
      if (choosesCreated.current) setAccountId(String(account.id))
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
    return (
      <Outcome
        outcome={importFile.data}
        // The form comes back with the Account kept; its file field remounts empty, so the file goes too.
        onChooseAnother={() => {
          setFile(undefined)
          importFile.reset()
        }}
      />
    )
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
        createAccount={createAccount}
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
          <Select
            value={accountId}
            onValueChange={(value) => {
              choosesCreated.current = false
              setAccountId(value)
            }}
          >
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
            onCreate={(name) => {
              choosesCreated.current = true
              createAccount.mutate({
                body: { name, institution: INSTITUTION },
              })
            }}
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
