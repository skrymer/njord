import { useQueryClient } from "@tanstack/react-query"

/**
 * Reads every query again, for once an Import or an undo has succeeded: it changes every read of
 * transactions, whichever feature it is in. Never awaited, since it has succeeded whether or not they
 * can be read again.
 */
export function useRereadAll() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries()
}
