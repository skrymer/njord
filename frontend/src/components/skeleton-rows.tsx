import { Skeleton } from "@/components/ui/skeleton"

/** Three rows' shape, a label and a figure each, for a list or table still on its way (DESIGN.md: Loading). */
export function SkeletonRows() {
  return [0, 1, 2].map((row) => (
    <div key={row} className="flex items-center justify-between gap-4">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-4 w-16" />
    </div>
  ))
}
