import * as React from "react"

import { Button } from "@/components/ui/button"

/** Catches a screen that throws or whose file fails to load, so the window never goes blank. */
export class RouteErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) {
      return this.props.children
    }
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
}
