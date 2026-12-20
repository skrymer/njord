import { HttpResponse } from "msw"

/**
 * njord's backend not answering. The API schema declares no 503, so this is the tests' one untyped
 * reply, and it carries no problem detail: the screen shows its own reason for it.
 */
export function backendUnavailable() {
  return HttpResponse.json({ message: "unavailable" }, { status: 503 })
}

/**
 * A proxy's failure in plain text, not JSON, as a gateway answers when njord's backend is down. The
 * client throws a non-JSON body as its text, a string rather than an object.
 */
export function gatewayFailure() {
  return HttpResponse.text("Bad Gateway", { status: 502 })
}

/**
 * A refusal as the backend's ProblemDetail words it. The API schema declares no refusals, so no type
 * checks this body: it is the one place its shape, which the screen reads its reason from, is written.
 * Without a detail it is a refusal Spring makes itself (a malformed id or body, a missing part),
 * which carries none.
 */
export function problem(status: number, detail?: string) {
  return HttpResponse.json(detail ? { status, detail } : { status }, {
    status,
  })
}
