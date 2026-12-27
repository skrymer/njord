import { useQueryClient } from "@tanstack/react-query"

/**
 * Reads every query again, for after an Import or an undo: it changes every read of transactions,
 * whichever feature it is in. Never awaited, since its outcome stands whether or not they can be read
 * again.
 */
export function useRereadAll() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries()
}
