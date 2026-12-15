import { lazy, Suspense } from "react"

import { RouteErrorBoundary } from "@/components/route-error-boundary"

// Its own chunk, which every launch loads while it holds /; the first feature to take / leaves it
// to /design alone.
const DesignPage = lazy(() => import("@/pages/design-page"))

/** The design page is the app's only screen until the first feature takes /. */
export function App() {
  return (
    <RouteErrorBoundary>
      <Suspense>
        <DesignPage />
      </Suspense>
    </RouteErrorBoundary>
  )
}

export default App
