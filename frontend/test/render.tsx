import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render } from "@testing-library/react"

import { ThemeProvider } from "@/components/theme-provider"

/**
 * Renders under the providers main.tsx mounts the app with, and a query client of its own with
 * retries off, so no test sees another's cache or waits out a retry. setup.ts adds StrictMode.
 */
export function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>{children}</ThemeProvider>
      </QueryClientProvider>
    ),
  })
}
