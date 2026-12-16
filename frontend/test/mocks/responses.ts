import { HttpResponse } from "msw"

/**
 * njord's backend not answering. The API schema declares no 503, so this is the tests' one untyped
 * reply, and it carries no problem detail: the screen shows its own reason for it.
 */
export function backendUnavailable() {
  return HttpResponse.json({ message: "unavailable" }, { status: 503 })
}
