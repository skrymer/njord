import { Button } from "@/components/ui/button"

/**
 * What the router shows for a screen that threw or whose file failed to load, so the window never
 * goes blank.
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
