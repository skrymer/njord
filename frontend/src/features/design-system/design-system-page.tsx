import { Kbd } from "@/components/ui/kbd"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Wordmark } from "@/components/wordmark"

import { Actions } from "./actions"
import { DataDisplay } from "./data-display"
import { DoDont } from "./do-dont"
import { ExampleScreen } from "./example-screen"
import { Feedback } from "./feedback"
import { Foundations } from "./foundations"
import { Inputs } from "./inputs"
import { Navigation } from "./navigation"
import { Overlays } from "./overlays"

const anchors = [
  ["foundations", "Foundations"],
  ["actions", "Actions"],
  ["inputs", "Inputs"],
  ["navigation", "Navigation"],
  ["data", "Data"],
  ["feedback", "Feedback"],
  ["overlays", "Overlays"],
  ["rules", "Rules"],
  ["example", "Example"],
] as const

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-12 max-w-6xl items-center gap-6 px-8">
        <Wordmark />
        <nav
          aria-label="Sections"
          className="flex flex-1 items-center gap-4 overflow-x-auto"
        >
          {anchors.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="text-label whitespace-nowrap text-muted-foreground hover:text-foreground"
            >
              {label}
            </a>
          ))}
        </nav>
        <span className="text-caption whitespace-nowrap text-muted-foreground">
          Dark mode <Kbd>D</Kbd>
        </span>
      </div>
    </header>
  )
}

function Overview() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-2 px-8 py-12">
      <span className="text-caption text-muted-foreground">
        Themed from frontend/DESIGN.md
      </span>
      <h1 className="text-figure-lg">njord design system</h1>
      <p className="max-w-2xl text-body text-muted-foreground">
        A calm, data-dense finance tool for one person. Neutral surfaces, one
        accent, hairlines instead of shadows, and amounts that line up, coloured
        only by the way the money moved.
      </p>
    </div>
  )
}

/** The live reference for njord's tokens and components, at /design. */
export function DesignSystemPage() {
  return (
    <TooltipProvider>
      <div className="min-h-svh bg-background text-foreground">
        <Header />
        <main>
          <Overview />
          <Foundations />
          <Actions />
          <Inputs />
          <Navigation />
          <DataDisplay />
          <Feedback />
          <Overlays />
          <DoDont />
          <ExampleScreen />
        </main>
      </div>
    </TooltipProvider>
  )
}
