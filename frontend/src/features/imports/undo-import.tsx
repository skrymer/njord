import { useQueryClient } from "@tanstack/react-query"

import type { Import } from "@/api/generated"
import {
  listImportsQueryKey,
  undoImportMutation,
} from "@/api/generated/@tanstack/react-query.gen"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

import { MutationError } from "./mutation-error"
import { useDialogMutation } from "./use-dialog-mutation"

/** What undoing an Import that added [added] transactions does, as the user reads it. */
function consequence(added: number) {
  if (added === 0) {
    return "It added no transactions, so this only marks it Undone."
  }
  return `This removes the ${added} ${added === 1 ? "transaction" : "transactions"} it added.`
}

/** The dialog's buttons. Once the Import is undone, its details drop the Undo, and this dialog with it. */
function ConfirmUndo({ item }: { item: Import }) {
  const queryClient = useQueryClient()
  const undo = useDialogMutation({
    ...undoImportMutation(),
    onSuccess: (undone) => {
      queryClient.setQueryData<Import[]>(listImportsQueryKey(), (imports) =>
        imports?.map((listed) => (listed.id === undone.id ? undone : listed))
      )
      // Every query: an undo changes every read of transactions, whichever feature it is in. Not
      // awaited: the Import is undone whether or not they can be read again.
      void queryClient.invalidateQueries()
    },
  })
  return (
    <>
      {undo.isError && (
        <MutationError
          mutation={undo}
          title={`${item.fileName} wasn't undone`}
        />
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline" disabled={undo.isPending}>
            Cancel
          </Button>
        </DialogClose>
        <Button
          variant="destructive"
          disabled={undo.isPending}
          onClick={() => undo.mutate({ path: { importId: item.id } })}
        >
          Undo
        </Button>
      </DialogFooter>
    </>
  )
}

/** Undo, in the details of an Import that can be undone: a dialog that asks first. */
export function UndoImport({ item }: { item: Import }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Undo</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Undo this import?</DialogTitle>
          <DialogDescription>{consequence(item.added)}</DialogDescription>
        </DialogHeader>
        <ConfirmUndo item={item} />
      </DialogContent>
    </Dialog>
  )
}
