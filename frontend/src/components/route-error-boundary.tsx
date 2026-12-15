import * as React from "react"

import { Button } from "@/components/ui/button"

/**
 * What a screen that threw or whose file failed to load shows instead, so the window never goes
 * blank: the router's errorElement, and RouteErrorBoundary's fallback outside the router.
 */
export function RouteError() {
  return (
    <div
      role="alert"
      aria-labelledby="route-error-title"
      className="flex min-h-svh flex-col items-center justify-center gap-3 p-6"
    >
      <h1 id="route-error-title" className="text-page-title">
        njord couldn't load this screen
      </h1>
      <p className="text-body text-muted-foreground">
        Reloading usually brings it back.
      </p>
      <Button onClick={() => window.location.reload()}>Reload</Button>
    </div>
  )
}

/** Catches what throws outside the router's own error handling. */
export class RouteErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <RouteError /> : this.props.children
  }
}
