import type { UseMutationResult } from "@tanstack/react-query"

import { LoadError } from "@/components/load-error"

/**
 * A failed mutation's banner, with the backend's reason and a Retry that sends the same request again,
 * unless the request was too large (413), which the same request always is.
 */
export function MutationError<TVariables>({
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
