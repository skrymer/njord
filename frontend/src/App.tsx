import { lazy, Suspense } from "react"
import { createBrowserRouter, Navigate, RouterProvider } from "react-router"

import {
  RouteError,
  RouteErrorBoundary,
} from "@/components/route-error-boundary"
import { WorkspaceLayout } from "@/features/workspace"
import ImportsPage from "@/pages/imports-page"

// Its own chunk, loaded only when /design is opened.
const DesignPage = lazy(() => import("@/pages/design-page"))

const router = () =>
  createBrowserRouter([
    {
      // A screen that throws, or whose file fails to load, shows the error, never the router's own page.
      errorElement: <RouteError />,
      children: [
        {
          element: <WorkspaceLayout />,
          children: [
            // Money in & out takes / once it is built; until then the workspace opens on Imports.
            { index: true, element: <Navigate to="/imports" replace /> },
            { path: "imports", element: <ImportsPage /> },
          ],
        },
        {
          path: "design",
          element: (
            <Suspense>
              <DesignPage />
            </Suspense>
          ),
        },
      ],
    },
  ])

/** The app's screens: the workspace, and the design page on its own route. */
export function App() {
  return (
    <RouteErrorBoundary>
      <RouterProvider router={router()} />
    </RouteErrorBoundary>
  )
}

export default App
