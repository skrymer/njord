import { lazy, Suspense } from "react"

// Its own chunk, so the page's charts and showcase never load with the app.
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
