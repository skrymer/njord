import { StrictMode, type ReactNode } from "react"
import { render } from "@testing-library/react"

import { ThemeProvider } from "@/components/theme-provider"

/** Renders under the providers main.tsx mounts the app with, StrictMode included. */
export function renderWithProviders(ui: ReactNode) {
  return render(ui, {
    wrapper: ({ children }) => (
      <StrictMode>
        <ThemeProvider>{children}</ThemeProvider>
      </StrictMode>
    ),
  })
}
