import { HttpResponse } from "msw"

/**
 * njord's backend not answering. The API schema declares no 503, so this is the tests' one untyped
 * reply, and it carries no problem detail: the screen shows its own reason for it.
 */
export function backendUnavailable() {
  return HttpResponse.json({ message: "unavailable" }, { status: 503 })
}

/**
 * A refusal as the backend's ProblemDetail words it. The API schema declares no refusals, so no type
 * checks this body: it is the one place its shape, which the screen reads its reason from, is written.
 */
export function problem(status: number, detail: string) {
  return HttpResponse.json({ status, detail }, { status })
}
