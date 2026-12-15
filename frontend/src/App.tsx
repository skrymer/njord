import { lazy, Suspense } from "react"

// Its own chunk, which every launch loads while it holds /; the first feature to take / leaves it
// to /design alone.
const DesignPage = lazy(() => import("@/pages/design-page"))

/** The design page is the app's only screen until the first feature takes /. */
export function App() {
  return (
    <Suspense>
      <DesignPage />
    </Suspense>
  )
}

export default App
