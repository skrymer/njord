import { useId, useRef, useState } from "react"
import {
  type UseQueryResult,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import {
  CircleCheckIcon,
  CircleXIcon,
  FileUpIcon,
  TriangleAlertIcon,
} from "lucide-react"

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
} from "@/api/generated/@tanstack/react-query.gen"
import { LoadError } from "@/components/load-error"
import { MutationError } from "@/components/mutation-error"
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
import {
  type StampedMutation,
  useDialogMutation,
} from "@/hooks/use-dialog-mutation"
import { useRereadAll } from "@/hooks/use-reread-all"
import { z } from "@/lib/zod"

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
  const flagged = outcome.status === "FLAGGED"
  return (
    <Alert role="status" aria-labelledby={titleId}>
      {flagged ? (
        <TriangleAlertIcon className="text-warning" />
      ) : (
        <CircleCheckIcon className="text-success" />
      )}
      <AlertTitle id={titleId}>{flagged ? "Flagged" : "Imported"}</AlertTitle>
      {/* Wrapped, not cut short: the sentence names the file and the Account, and both must read whole. */}
      <AlertDescription className="wrap-anywhere">
        {flagged && <p className="text-warning">{outcome.reason}</p>}
        <p>
          {outcome.fileName}: {outcome.added}{" "}
          {outcome.added === 1 ? "row" : "rows"} added to {outcome.account.name}
          , {outcome.skipped} skipped as already imported
        </p>
      </AlertDescription>
    </Alert>
  )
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

const newAccountSchema = z.object({ name: z.string().trim().min(1) })
type NewAccountForm = z.infer<typeof newAccountSchema>

function NewAccountFields({
  onCreate,
  creating,
}: {
  onCreate: (newAccount: NewAccountForm) => void
  creating: boolean
}) {
  const [name, setName] = useState<NewAccountForm["name"]>("")
  const newAccount = newAccountSchema.safeParse({ name })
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
        disabled={!newAccount.success || creating}
        onClick={() => newAccount.success && onCreate(newAccount.data)}
      >
        Create account
      </Button>
    </FieldGroup>
  )
}

const importSchema = z.object({
  file: z.instanceof(File),
  accountId: z.number(),
})
type ImportFields = z.infer<typeof importSchema>

function ImportForm() {
  const [file, setFile] = useState<ImportFields["file"]>()
  const [choice, setChoice] = useState<
    ImportFields["accountId"] | typeof NEW_ACCOUNT
  >()
  const accountsQuery = useQuery(listAccountsOptions())
  const queryClient = useQueryClient()
  const importFile = useDialogMutation({
    ...importFileMutation(),
    onSuccess: useRereadAll(),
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
      if (choosesCreated.current) setChoice(account.id)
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
  const account = accounts.find(({ id }) => id === choice)
  const fields = importSchema.safeParse({ file, accountId: account?.id })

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
        if (fields.success) {
          const { file, accountId } = fields.data
          importFile.mutate({ path: { accountId }, body: { file } })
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
            value={String(choice ?? "")}
            onValueChange={(value) => {
              choosesCreated.current = false
              setChoice(
                value === NEW_ACCOUNT
                  ? value
                  : accounts.find(({ id }) => String(id) === value)?.id
              )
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
        {choice === NEW_ACCOUNT && (
          <NewAccountFields
            onCreate={(newAccount) => {
              choosesCreated.current = true
              createAccount.mutate({
                body: { ...newAccount, institution: INSTITUTION },
              })
            }}
            creating={createAccount.isPending}
          />
        )}
      </FieldGroup>
      <DialogFooter>
        <Button
          type="submit"
          disabled={!fields.success || importFile.isPending}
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
