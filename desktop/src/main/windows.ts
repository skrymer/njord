import { shownWindow } from "./lifecycle.ts"

/** The windows beside a screen, which close with it: the API key's and the design page's. */
const BESIDE = ["keys", "design"] as const
export type Beside = (typeof BESIDE)[number]

/** The app's windows by role: the three screens, and those beside them. */
export type Role = "splash" | "main" | "failed" | Beside

/** The main window's size when it isn't maximized, which it opens as. */
export const OPENING_SIZE = { width: 1280, height: 800 }
/** The narrowest width the design document supports, which the main window can't be made narrower than. */
export const MIN_WIDTH = 1024

/** The main window's size and minimum width on a screen with [workArea] free: never more than it has. */
export const mainWindowSize = (workArea: {
  width: number
  height: number
}) => ({
  width: Math.min(OPENING_SIZE.width, workArea.width),
  height: Math.min(OPENING_SIZE.height, workArea.height),
  minWidth: Math.min(MIN_WIDTH, workArea.width),
})

type Window = { isDestroyed(): boolean; isVisible(): boolean; destroy(): void }

/** The order a second launch looks for a window to focus in: a screen first, those beside it last. */
const FOCUS: Role[] = ["failed", "main", "splash", ...BESIDE]

/**
 * The app's open windows. Those beside a screen belong to it: they close with the main or the
 * failure window and whenever the screen changes, so none keeps the app alive alone
 * (window-all-closed quits the app).
 */
export class Windows<W extends Window> {
  private open: Partial<Record<Role, W>> = {}

  /** The window in [role], or null when there's none or it was destroyed. */
  get(role: Role): W | null {
    const window = this.open[role]
    if (window && !window.isDestroyed()) return window
    delete this.open[role]
    return null
  }

  set(role: Role, window: W) {
    this.open[role] = window
  }

  /** Destroys every window but [keep], those beside a screen among them, and forgets them. */
  closeAllBut(keep: W | null) {
    for (const [role, window] of Object.entries(this.open) as [Role, W][]) {
      if (window === keep) continue
      if (!window.isDestroyed()) window.destroy()
      delete this.open[role]
    }
  }

  /** Forgets the window in [role], which closed; with the main or the failure window go those beside it. */
  closed(role: Role) {
    delete this.open[role]
    if (role !== "main" && role !== "failed") return
    for (const beside of BESIDE) {
      this.get(beside)?.destroy()
      delete this.open[beside]
    }
  }

  /** The window a second launch focuses: the first shown in FOCUS's order. */
  shown(): W | undefined {
    return shownWindow(FOCUS.map((role) => this.get(role)))
  }
}
