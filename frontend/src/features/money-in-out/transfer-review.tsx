import { type Ref, type RefObject, useEffect, useRef, useState } from "react"
import { type QueryKey, useQueryClient } from "@tanstack/react-query"
import { ArrowLeftRightIcon } from "lucide-react"

import type { AmbiguousTransfersResponse } from "@/api/generated"
import {
  ambiguousTransfersOptions,
  pairTransferMutation,
  rejectMatchMutation,
} from "@/api/generated/@tanstack/react-query.gen"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { MutationError } from "@/components/mutation-error"
import { Button } from "@/components/ui/button"
import { useDialogMutation } from "@/hooks/use-dialog-mutation"

import { type Outcome, OutcomeNote, type Verdict } from "./outcome-note"
import { type Answer, ReviewGroup } from "./review-group"
import { RowSheet } from "./row-sheet"

/**
 * Says how many [groups] are left for the user to pair, which are one or more. Its [ref] is the
 * Review button.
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

/**
 * The user's last answer, sent and then all read again. It is busy until both are done, as what is
 * listed may be answered already. [onSaved] is called once all is read again after one that worked.
 */
function useAnswer(onSaved: () => void) {
  const queryClient = useQueryClient()
  const [isRereading, setIsRereading] = useState(false)
  const rereadAfter = async (saved: boolean) => {
    setIsRereading(true)
    await queryClient.invalidateQueries()
    setIsRereading(false)
    if (saved) onSaved()
  }
  // Not awaited: the answer stands whether or not the rest can be read again. A refused one is
  // read again too, since the two are no longer as they were.
  const onSettled = (_: unknown, error: Error | null) =>
    void rereadAfter(!error)
  const pair = useDialogMutation({ ...pairTransferMutation(), onSettled })
  const reject = useDialogMutation({ ...rejectMatchMutation(), onSettled })
  const mutationOf = (verdict?: Verdict) =>
    verdict === "Not a transfer" ? reject : pair
  const [answered, setAnswered] = useState<Answer>()
  /** How it went; the other mutation holds an earlier one's outcome. */
  const answer = mutationOf(answered?.verdict)
  const outcome: Outcome | undefined = answered &&
    answer.data && { ...answered, ...answer.data }
  return {
    answer,
    outcome,
    isBusy: answer.isPending || isRereading,
    send: (next: Answer) => {
      setAnswered(next)
      mutationOf(next.verdict).mutate({
        path: { outId: next.out.id, intoId: next.into.id },
      })
    },
    reset: () => {
      pair.reset()
      reject.reset()
    },
  }
}

/**
 * The [groups] of transactions the user is to pair, each of one amount: a banner, and its sheet. They
 * are an earlier read's when [isStale]. The screen reads its [figures], the groups among them, by
 * these keys, and its [heading] takes the focus when nothing here can.
 */
export function TransferReview({
  groups,
  isStale,
  figures,
  heading,
}: {
  groups: AmbiguousTransfersResponse[]
  isStale: boolean
  figures: QueryKey[]
  heading: RefObject<HTMLHeadingElement | null>
}) {
  const [showing, setShowing] = useState<"banner" | "sheet" | "note">("banner")
  const note = useRef<HTMLDivElement>(null)
  const review = useRef<HTMLButtonElement>(null)
  const queryClient = useQueryClient()
  const { answer, outcome, isBusy, send, reset } = useAnswer(() => {
    // With one of the figures unread, the screen's error is under the sheet.
    const left = queryClient.getQueryData(ambiguousTransfersOptions().queryKey)
    const failed = figures.some(
      (queryKey) => queryClient.getQueryState(queryKey)?.status === "error"
    )
    if (left?.length === 0 || failed) setShowing("note")
  })
  // Opened again before a refused answer's amounts are read, it can turn out to have nothing in it.
  // It stays open while an answer is sent, to say how it went.
  const isEmpty =
    groups.length === 0 && !outcome && !answer.isError && !answer.isPending
  if (showing === "sheet" && isEmpty) setShowing("banner")
  // Not under the note when they couldn't be read again: they count the amount answered too.
  const isOffered = groups.length > 0 && !(showing === "note" && isStale)
  // No note takes the place of a Review that goes when a refusal left nothing to pair.
  const isRefusedAway = showing === "banner" && !isOffered && answer.isError
  const instead = isRefusedAway ? heading : note
  useEffect(() => {
    // A Review that goes with the focus on it leaves it on nothing: what is there instead takes it.
    // The user may have scrolled on since, so the page stays where it is.
    if (document.activeElement === document.body)
      instead.current?.focus({ preventScroll: true })
  }, [showing, isOffered, instead])
  return (
    <>
      {showing === "note" && outcome && (
        <OutcomeNote
          ref={note}
          outcome={outcome}
          onDismiss={() => {
            setShowing("banner")
            ;(review.current ?? heading.current)?.focus()
          }}
        />
      )}
      {isOffered && (
        <ReviewBanner
          ref={review}
          groups={groups}
          onReview={() => {
            // One that worked is still to end on its note, once all is read again.
            if (!isBusy || answer.isError) reset()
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
        // Neither is there when a refusal left nothing to pair.
        onClosed={() =>
          (note.current ?? review.current ?? heading.current)?.focus()
        }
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
          <fieldset disabled={isBusy} className="flex min-w-0 flex-col gap-6">
            {/* Keyed by all that is in it, so a changed one has nothing chosen. */}
            {groups.map((group) => (
              <ReviewGroup
                key={JSON.stringify(group)}
                group={group}
                onChoose={() => {
                  // Its Retry would send the two chosen before.
                  if (answer.isError) answer.reset()
                }}
                onAnswer={send}
              />
            ))}
          </fieldset>
        </div>
      </RowSheet>
    </>
  )
}
