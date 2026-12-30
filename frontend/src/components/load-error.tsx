import { useId } from "react"
import { CircleAlertIcon } from "lucide-react"

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

/**
 * The reason a backend's refusal gives, its problem detail's `detail`. The generated client throws
 * the response's body, which it types as an Error, so the shape is checked here. A 502 is the desktop
 * shell's, for a call it couldn't pass on: its detail says why it couldn't, and is no backend's reason.
 */
function reasonOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("detail" in error)) {
    return undefined
  }
  if ("status" in error && error.status === 502) return undefined
  return typeof error.detail === "string" ? error.detail : undefined
}

/**
 * A screen's data that failed to load: says why when the backend gave a reason, and stays until
 * the user retries; with no `onRetry`, for a request that can't succeed again, until they move on.
 */
export function LoadError({
  title,
  error,
  onRetry,
}: {
  title: string
  error?: unknown
  onRetry?: () => void
}) {
  const titleId = useId()
  return (
    <Alert variant="destructive" aria-labelledby={titleId}>
      <CircleAlertIcon />
      {/* A title can name a file or an Account, which may have nowhere to break. */}
      <AlertTitle id={titleId} className="wrap-anywhere">
        {title}
      </AlertTitle>
      <AlertDescription>
        {reasonOf(error) ??
          "njord's backend didn't answer. Retrying usually brings it back."}
      </AlertDescription>
      {onRetry && (
        <AlertAction>
          {/* A plain button: a banner can sit inside a form, which a Retry must not submit. */}
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </AlertAction>
      )}
    </Alert>
  )
}
