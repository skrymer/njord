import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { Blob as NodeBlob, File as NodeFile } from "node:buffer"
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
// A multipart upload: Vitest 5.1's jsdom compat Request rebuilds a jsdom FormData for Node's fetch,
// and loses each file's name and bytes on the way. Send uploads in Node's own types, end to end.
globalThis.Request = Object.getPrototypeOf(Request) as typeof Request
globalThis.Blob = NodeBlob as unknown as typeof Blob
globalThis.File = NodeFile as unknown as typeof File
globalThis.FormData = (
  await new Response("", {
    headers: { "content-type": "application/x-www-form-urlencoded" },
  }).formData()
).constructor as typeof FormData

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
})
afterAll(() => server.close())
