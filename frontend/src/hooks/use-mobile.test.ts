import { act, renderHook } from "@testing-library/react"

import { useIsMobile } from "./use-mobile"

/** A viewport of a given width whose media queries answer as a browser's would, and fire on resize. */
function fakeViewport(width: number) {
  const listeners = new Set<() => void>()
  const matches = (query: string) =>
    query === "(max-width: 767px)" && width <= 767
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        get matches() {
          return matches(query)
        },
        media: query,
        addEventListener: (type: string, listener: () => void) => {
          if (type === "change") listeners.add(listener)
        },
        removeEventListener: (type: string, listener: () => void) => {
          if (type === "change") listeners.delete(listener)
        },
      }) as unknown as MediaQueryList
  )
  return {
    resize(to: number) {
      width = to
      act(() => listeners.forEach((listener) => listener()))
    },
    listening: () => listeners.size,
  }
}

afterEach(() => vi.restoreAllMocks())

it("reports a window narrower than 768px as mobile", () => {
  // Given a 767px window
  fakeViewport(767)
  // When the hook reads it
  const { result } = renderHook(() => useIsMobile())
  // Then it is mobile
  expect(result.current).toBe(true)
})

it("reports a window 768px wide or wider as not mobile", () => {
  // Given a 768px window
  fakeViewport(768)
  // When the hook reads it
  const { result } = renderHook(() => useIsMobile())
  // Then it is not mobile
  expect(result.current).toBe(false)
})

it("follows the window across the breakpoint as it is resized", () => {
  // Given a desktop window, read by the hook
  const viewport = fakeViewport(1280)
  const { result } = renderHook(() => useIsMobile())
  // When it is narrowed past the breakpoint
  viewport.resize(700)
  // Then the hook reports mobile
  expect(result.current).toBe(true)
})

it("stops listening to the window once unmounted", () => {
  // Given the hook reading a window
  const viewport = fakeViewport(1280)
  const { unmount } = renderHook(() => useIsMobile())
  // When it unmounts
  unmount()
  // Then nothing is left listening for resizes
  expect(viewport.listening()).toBe(0)
})
