import { useId } from "react"
import { CircleAlertIcon } from "lucide-react"

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

/** A screen's data that failed to load: says so, and stays until the user retries. */
export function LoadError({
  title,
  onRetry,
}: {
  title: string
  onRetry: () => void
}) {
  const titleId = useId()
  return (
    <Alert variant="destructive" aria-labelledby={titleId}>
      <CircleAlertIcon />
      <AlertTitle id={titleId}>{title}</AlertTitle>
      <AlertDescription>
        njord's backend didn't answer. Retrying usually brings it back.
      </AlertDescription>
      <AlertAction>
        {/* A plain button: a banner can sit inside a form, which a Retry must not submit. */}
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </AlertAction>
    </Alert>
  )
}
