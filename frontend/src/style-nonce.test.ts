import { getNonce, setNonce } from "get-nonce"
import { applyStyleNonce } from "./style-nonce"

describe("the page's style nonce", () => {
  afterEach(() => document.head.replaceChildren())

  it("is handed to get-nonce, where Radix reads it for the style elements it injects", () => {
    // Given a page naming its nonce, as the desktop shell serves it
    document.head.innerHTML = '<meta property="csp-nonce" nonce="bm9uY2U=">'

    // When it is applied
    const nonce = applyStyleNonce()

    // Then get-nonce gives it
    expect(nonce).toBe("bm9uY2U=")
    expect(getNonce()).toBe("bm9uY2U=")
  })

  it("is none on a page that names none, or an empty one", () => {
    // Given a page with no csp-nonce meta, and then one whose nonce is empty

    // When it is applied to each
    const none = applyStyleNonce()
    document.head.innerHTML = '<meta property="csp-nonce" nonce="">'
    const empty = applyStyleNonce()

    // Then there is none either time
    expect(none).toBeUndefined()
    expect(empty).toBeUndefined()
  })

  it("stays as get-nonce already holds it on a page that names none", () => {
    // Given a nonce get-nonce already holds, and a page with no csp-nonce meta
    setNonce("ZWFybGllcg==")

    // When it is applied
    applyStyleNonce()

    // Then get-nonce still holds that one
    expect(getNonce()).toBe("ZWFybGllcg==")
  })
})
