import { type RefObject, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"

import type { Import } from "@/api/generated"
import {
  listImportsQueryKey,
  undoImportMutation,
} from "@/api/generated/@tanstack/react-query.gen"
import { MutationError } from "@/components/mutation-error"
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
import { useDialogMutation } from "@/hooks/use-dialog-mutation"
import { useRereadAll } from "@/hooks/use-reread-all"

/** What undoing an Import that added [added] transactions does, as the user reads it. */
function consequence(added: number) {
  if (added === 0) {
    return "It added no transactions, so this only marks it Undone."
  }
  return `This removes the ${added} ${added === 1 ? "transaction" : "transactions"} it added.`
}

/**
 * Undo, in the details of an Import that can be undone: a dialog that asks first. It can't be closed
 * while the undo runs, so a failure shows there. Once the Import is undone, its details drop all this,
 * and the focus goes to [details], as the Undo it would go back to is gone.
 */
export function UndoImport({
  item,
  details,
}: {
  item: Import
  details: RefObject<HTMLElement | null>
}) {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const rereadAll = useRereadAll()
  const undo = useDialogMutation({
    ...undoImportMutation(),
    onSuccess: (undone) => {
      queryClient.setQueryData<Import[]>(listImportsQueryKey(), (imports) =>
        imports?.map((listed) => (listed.id === undone.id ? undone : listed))
      )
    },
    // After a failure too: the Import may be undone all the same, elsewhere or with its answer lost.
    onSettled: rereadAll,
  })
  const changeOpen = (next: boolean) => {
    if (undo.isPending) return
    // A dialog opened again asks afresh, without the last failure.
    undo.reset()
    setOpen(next)
  }
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Undo</Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={!undo.isPending}
        // The dialog then moves it on to the Undo, while there is one.
        onCloseAutoFocus={() => details.current?.focus()}
      >
        <DialogHeader>
          <DialogTitle>Undo this import?</DialogTitle>
          <DialogDescription>{consequence(item.added)}</DialogDescription>
        </DialogHeader>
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
      </DialogContent>
    </Dialog>
  )
}
