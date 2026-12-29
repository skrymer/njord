import { useQueryClient } from "@tanstack/react-query"

/**
 * Reads every query again, for after an Import, an undo, a pairing or an unpairing: it changes what is
 * read of transactions, whichever feature that is in. Never awaited, since its outcome stands whether
 * or not they can be read again.
 */
export function useRereadAll() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries()
}
