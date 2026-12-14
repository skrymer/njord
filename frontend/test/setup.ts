import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { server } from "./mocks/node"

// Browser APIs jsdom lacks, which the sidebar (matchMedia) and Radix and Recharts (ResizeObserver) read.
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
// jsdom has no 2D canvas and says so on every call; the design page's contrast check then measures nothing.
HTMLCanvasElement.prototype.getContext = () => null
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
})
afterAll(() => server.close())
