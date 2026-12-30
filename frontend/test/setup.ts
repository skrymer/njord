import "@testing-library/jest-dom/vitest"
import { cleanup, configure } from "@testing-library/react"
import { client } from "@/api/generated/client.gen"
import { server } from "./mocks/node"

// Browser APIs jsdom lacks, which the sidebar (matchMedia), Radix and Recharts (ResizeObserver) and Radix Select (scrollIntoView) read.
// A desktop window that matches no media query, and an observer that never reports.
window.matchMedia ??= (query: string) =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// Radix Select scrolls its highlighted option into view; jsdom lays nothing out.
Element.prototype.scrollIntoView ??= () => {}
// Radix Select captures the pointer when its trigger is pressed; jsdom implements no pointer capture.
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
// The client calls /api relative to the page, which a Request outside a browser cannot resolve.
client.setConfig({ baseUrl: window.location.origin })

// Every render runs under StrictMode, whose second effect run shows an effect that doesn't clean up after itself.
// A wait gets 3 s, not 1: a file's first render takes over a second on a busy machine. It stays under Vitest's 5 s a test.
// A test id is the element's data-slot, as shadcn's components carry it and Playwright's config reads it.
configure({
  reactStrictMode: true,
  asyncUtilTimeout: 3_000,
  testIdAttribute: "data-slot",
})

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
})
afterAll(() => server.close())
