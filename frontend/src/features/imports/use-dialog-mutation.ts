import { useRef, useState } from "react"
import {
  type UseMutationOptions,
  type UseMutationResult,
  useMutation,
} from "@tanstack/react-query"

/** A mutation, with when it last failed: its own state records when it was sent, not when it failed. */
export type StampedMutation<TData, TVariables> = UseMutationResult<
  TData,
  Error,
  TVariables
> & { failedAt: number }

/**
 * A dialog's mutation: it sends one request at a time, ignoring a send while one is in flight, and
 * records when it last failed. It takes no onError, since that is its own.
 */
export function useDialogMutation<TData, TVariables>(
  options: Omit<UseMutationOptions<TData, Error, TVariables>, "onError">
): StampedMutation<TData, TVariables> {
  const [failedAt, setFailedAt] = useState(0)
  // Read at the send, not from the render: a double-click's second press lands before isPending
  // disables the button.
  const sending = useRef(false)
  const mutation = useMutation({
    ...options,
    onError: () => setFailedAt(Date.now()),
    onSettled: (...outcome) => {
      sending.current = false
      return options.onSettled?.(...outcome)
    },
  })
  const mutate: typeof mutation.mutate = (...args) => {
    if (sending.current) return
    sending.current = true
    mutation.mutate(...args)
  }
  return { ...mutation, mutate, failedAt }
}
