import type { UseMutationResult } from "@tanstack/react-query"

import { LoadError } from "@/components/load-error"

/**
 * Whether the same request is refused however often it is sent: it is too large (413), or what is
 * stored rules it out (409).
 */
export function refusedAgain(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error.status === 413 || error.status === 409)
  )
}

/**
 * A failed mutation's banner, with the backend's reason and a Retry that sends the same request again,
 * unless it would only be refused again.
 */
export function MutationError<TVariables>({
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
      onRetry={
        refusedAgain(mutation.error)
          ? undefined
          : () => mutation.mutate(mutation.variables as TVariables)
      }
    />
  )
}
