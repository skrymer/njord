import { type Ref, useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowLeftRightIcon } from "lucide-react"

import {
  type AmbiguousTransfersResponse,
  pairTransfer,
  rejectMatch,
} from "@/api/generated"
import { ambiguousTransfersOptions } from "@/api/generated/@tanstack/react-query.gen"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { MutationError } from "@/components/mutation-error"
import { Button } from "@/components/ui/button"
import { useDialogMutation } from "@/hooks/use-dialog-mutation"

import { type Outcome, OutcomeNote } from "./outcome-note"
import { type Answer, ReviewGroup } from "./review-group"
import { RowSheet } from "./row-sheet"

/**
 * Says how many [groups] are left for the user to pair, when there are any. Its [ref] is the Review
 * button.
 */
function ReviewBanner({
  groups,
  onReview,
  ref,
}: {
  groups: AmbiguousTransfersResponse[]
  onReview: () => void
  ref: Ref<HTMLButtonElement>
}) {
  if (groups.length === 0) return null
  const one = groups.length === 1
  return (
    <Alert role="status">
      <ArrowLeftRightIcon aria-hidden />
      <AlertTitle>
        {one
          ? "1 amount could be a transfer in more than one way"
          : `${groups.length} amounts could be transfers in more than one way`}
      </AlertTitle>
      <AlertDescription>
        {one ? "It counts" : "They count"} as money in or out until paired.
      </AlertDescription>
      <AlertAction>
        <Button ref={ref} variant="outline" size="sm" onClick={onReview}>
          Review
        </Button>
      </AlertAction>
    </Alert>
  )
}

/** The [groups] of transactions the user is to pair, each of one amount: a banner, and its sheet. */
export function TransferReview({
  groups,
}: {
  groups: AmbiguousTransfersResponse[]
}) {
  const [showing, setShowing] = useState<"banner" | "sheet" | "note">("banner")
  const note = useRef<HTMLDivElement>(null)
  const review = useRef<HTMLButtonElement>(null)
  const queryClient = useQueryClient()
  const [isRereading, setIsRereading] = useState(false)
  /** Until it is done, the fieldset is disabled: the amounts in it may be answered already. */
  const reread = async () => {
    setIsRereading(true)
    await queryClient.invalidateQueries()
    setIsRereading(false)
  }
  /** Ends on the note with none left to pair, or when what is left can't be read. */
  const closeWhenDone = async () => {
    await reread()
    const left = queryClient.getQueryData(ambiguousTransfersOptions().queryKey)
    const failed = queryClient
      .getQueryCache()
      .findAll({ type: "active" })
      .some(({ state }) => state.status === "error")
    if (left?.length === 0 || failed) setShowing("note")
  }
  const answer = useDialogMutation({
    mutationFn: async ({ verdict, out, into }: Answer) => {
      const send = verdict === "Paired" ? pairTransfer : rejectMatch
      const { data } = await send({
        path: { outId: out.id, intoId: into.id },
        throwOnError: true,
      })
      return { verdict, out, into, thenPaired: data.thenPaired }
    },
    // Not awaited: the answer stands whether or not the rest can be read again. A refused one is
    // read again too, since the two are no longer as they were.
    onSettled: (_, error) => void (error ? reread() : closeWhenDone()),
  })
  const outcome: Outcome | undefined = answer.data
  return (
    <>
      {showing === "note" && outcome ? (
        <OutcomeNote
          ref={note}
          outcome={outcome}
          onDismiss={() => setShowing("banner")}
        />
      ) : (
        <ReviewBanner
          ref={review}
          groups={groups}
          onReview={() => {
            answer.reset()
            setShowing("sheet")
          }}
        />
      )}
      <RowSheet
        title="Which of these are the same money?"
        description="The amounts match, but there is more than one way to pair them."
        wide
        open={showing === "sheet"}
        isPending={answer.isPending}
        onOpenChange={() => setShowing("banner")}
        onClosed={() => (note.current ?? review.current)?.focus()}
      >
        <div className="flex flex-col gap-6 px-4 pb-4">
          {/* Stays in view, as the amount answered can be far down the sheet. */}
          <div className="sticky top-0 z-10 bg-popover empty:hidden">
            {answer.isError && (
              <MutationError
                mutation={answer}
                title="Your answer wasn't saved"
              />
            )}
            {outcome && <OutcomeNote outcome={outcome} />}
          </div>
          {/* It disables every button in it. */}
          <fieldset
            disabled={answer.isPending || isRereading}
            className="flex min-w-0 flex-col gap-6"
          >
            {/* Keyed by all that is in it, so a changed one has nothing chosen. */}
            {groups.map((group) => (
              <ReviewGroup
                key={JSON.stringify(group)}
                group={group}
                onAnswer={(answered) => answer.mutate(answered)}
              />
            ))}
          </fieldset>
        </div>
      </RowSheet>
    </>
  )
}
