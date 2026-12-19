import userEvent from "@testing-library/user-event"
import { act, fireEvent, screen } from "@testing-library/react"
import { onTestFinished } from "vitest"

import { useTheme } from "@/components/theme-provider"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { renderWithProviders } from "../../test/render"

function theme() {
  return document.documentElement.classList.contains("dark") ? "dark" : "light"
}

/** The page's theme, or "neither" when its root names neither light nor dark, or both. */
function shownTheme() {
  const root = document.documentElement.classList
  if (root.contains("dark") === root.contains("light")) return "neither"
  return root.contains("dark") ? "dark" : "light"
}

/**
 * An OS in [scheme], which the page asks through matchMedia, and which changes when the test says.
 * An empty query matches every device, as a browser answers it.
 */
function osIn(scheme: "light" | "dark") {
  let dark = scheme === "dark"
  const listeners = new Set<() => void>()
  const asked = vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        get matches() {
          if (query.trim() === "") return true
          return query === "(prefers-color-scheme: dark)" && dark
        },
        media: query,
        addEventListener: (type: string, listener: () => void) => {
          if (type === "change") listeners.add(listener)
        },
        removeEventListener: (type: string, listener: () => void) => {
          if (type === "change") listeners.delete(listener)
        },
      }) as unknown as MediaQueryList
  )
  onTestFinished(() => asked.mockRestore())
  return {
    turns(next: "light" | "dark") {
      dark = next === "dark"
      act(() => listeners.forEach((listener) => listener()))
    },
  }
}

describe("the theme", () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ""
  })
  afterEach(async () => {
    localStorage.clear()
    // Lets the frames a switch scheduled run out, so none lands in the next test
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done))
    )
  })

  it("leaves the theme alone when another window changes a theme in its session storage", () => {
    // Given the page light, on a light OS
    osIn("light")
    localStorage.setItem("theme", "light")
    renderWithProviders(<p>Page</p>)

    // When another window's session storage sets theme to dark
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: "theme",
        oldValue: null,
        newValue: "dark",
        storageArea: sessionStorage,
      })
    )

    // Then the page stays light
    expect(shownTheme()).toBe("light")
  })

  it("leaves the theme alone when another window saves some other key", () => {
    // Given light saved, on a dark OS
    osIn("dark")
    localStorage.setItem("theme", "light")
    renderWithProviders(<p>Page</p>)

    // When another window saves some other key
    localStorage.setItem("sidebar", "open")
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: "sidebar",
        oldValue: null,
        newValue: "open",
        storageArea: localStorage,
      })
    )

    // Then the page stays light
    expect(shownTheme()).toBe("light")
  })

  it("follows the OS again when another window removes the saved theme", () => {
    // Given light saved, on a dark OS
    osIn("dark")
    localStorage.setItem("theme", "light")
    renderWithProviders(<p>Page</p>)

    // When another window removes the saved theme
    localStorage.removeItem("theme")
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: "theme",
        oldValue: "light",
        newValue: null,
        storageArea: localStorage,
      })
    )

    // Then the page follows the OS, dark
    expect(shownTheme()).toBe("dark")
  })

  it("stops answering d once the page closes", async () => {
    // Given light saved, on a light OS, and the page closed
    osIn("light")
    localStorage.setItem("theme", "light")
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>).unmount()

    // When the user presses d
    await user.keyboard("d")

    // Then light is still the saved theme
    expect(localStorage.getItem("theme")).toBe("light")
  })

  it("opens on the OS theme when the saved theme is one it doesn't know", () => {
    // Given an empty theme saved, on a dark OS
    osIn("dark")
    localStorage.setItem("theme", "")

    // When the page opens
    renderWithProviders(<p>Page</p>)

    // Then it is dark
    expect(shownTheme()).toBe("dark")
  })

  it("tells a component the theme through useTheme, as it changes", async () => {
    // Given dark saved, on a light OS, and a component naming the theme
    osIn("light")
    localStorage.setItem("theme", "dark")
    const user = userEvent.setup()
    function ThemeName() {
      return <p>Theme: {useTheme().theme}</p>
    }
    renderWithProviders(<ThemeName />)
    const named = [screen.getByText(/^Theme:/).textContent]

    // When the user presses d
    await user.keyboard("d")
    named.push(screen.getByText(/^Theme:/).textContent)

    // Then it names dark, then light
    expect(named).toEqual(["Theme: dark", "Theme: light"])
  })

  it("shows the theme another window saves", () => {
    // Given the page light, on a light OS
    osIn("light")
    localStorage.setItem("theme", "light")
    renderWithProviders(<p>Page</p>)

    // When another window saves dark
    localStorage.setItem("theme", "dark")
    fireEvent(
      window,
      new StorageEvent("storage", {
        key: "theme",
        oldValue: "light",
        newValue: "dark",
        storageArea: localStorage,
      })
    )

    // Then the page is dark
    expect(shownTheme()).toBe("dark")
  })

  it("d switches the theme while a chart has focus", async () => {
    // Given the page light, on a light OS, with a focusable chart focused
    osIn("light")
    localStorage.setItem("theme", "light")
    const user = userEvent.setup()
    renderWithProviders(
      <svg role="img" aria-label="Spending" tabIndex={0}>
        <rect width="10" height="10" />
      </svg>
    )
    screen.getByRole("img", { name: "Spending" }).focus()

    // When the user presses d
    await user.keyboard("d")

    // Then the page is dark
    expect(shownTheme()).toBe("dark")
  })

  it("leaves the theme alone for a key other than d", async () => {
    // Given the page light, on a light OS
    osIn("light")
    localStorage.setItem("theme", "light")
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>)

    // When the user presses x
    await user.keyboard("x")

    // Then the page stays light
    expect(shownTheme()).toBe("light")
  })

  it("leaves the theme alone when d comes with Ctrl, Cmd or Alt", async () => {
    // Given the page light, on a light OS
    osIn("light")
    localStorage.setItem("theme", "light")
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>)

    // When the user presses Ctrl+D, Cmd+D and Alt+D
    await user.keyboard("{Control>}d{/Control}")
    const afterCtrl = shownTheme()
    await user.keyboard("{Meta>}d{/Meta}")
    const afterCmd = shownTheme()
    await user.keyboard("{Alt>}d{/Alt}")

    // Then the page stays light through each
    expect([afterCtrl, afterCmd, shownTheme()]).toEqual([
      "light",
      "light",
      "light",
    ])
  })

  it("switches once while d is held down", async () => {
    // Given the page light, on a light OS
    osIn("light")
    localStorage.setItem("theme", "light")
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>)

    // When the user holds d down, its key repeating
    await user.keyboard("{d>2/}")

    // Then the page switched once, to dark
    expect(shownTheme()).toBe("dark")
  })

  it("keeps the theme d chose when the page opens again", async () => {
    // Given light saved, on a light OS, and the page switched to dark by d
    osIn("light")
    localStorage.setItem("theme", "light")
    const user = userEvent.setup()
    const first = renderWithProviders(<p>Page</p>)
    await user.keyboard("d")

    // When the page closes and opens again
    first.unmount()
    document.documentElement.className = ""
    renderWithProviders(<p>Page</p>)

    // Then it opens dark
    expect(shownTheme()).toBe("dark")
  })

  it("d switches a page following a dark OS to light", async () => {
    // Given nothing saved, on a dark OS
    osIn("dark")
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>)

    // When the user presses d
    await user.keyboard("d")

    // Then the page is light
    expect(shownTheme()).toBe("light")
  })

  it("d switches a page following a light OS to dark", async () => {
    // Given nothing saved, on a light OS
    osIn("light")
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>)

    // When the user presses d
    await user.keyboard("d")

    // Then the page is dark
    expect(shownTheme()).toBe("dark")
  })

  it("d switches a light page to dark on a dark OS", async () => {
    // Given light saved, on a dark OS
    osIn("dark")
    localStorage.setItem("theme", "light")
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>)

    // When the user presses d
    await user.keyboard("d")

    // Then the page is dark
    expect(shownTheme()).toBe("dark")
  })

  it("d switches a dark page to light", async () => {
    // Given dark saved, on a light OS
    osIn("light")
    localStorage.setItem("theme", "dark")
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>)

    // When the user presses d
    await user.keyboard("d")

    // Then the page is light
    expect(shownTheme()).toBe("light")
  })

  it("keeps the theme d chose while the OS changes afterwards", async () => {
    // Given nothing saved, the page switched to dark by d on a light OS
    const os = osIn("light")
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>)
    await user.keyboard("d")

    // When the OS turns dark, then light again
    os.turns("dark")
    os.turns("light")

    // Then the page stays dark
    expect(shownTheme()).toBe("dark")
  })

  it("keeps the saved theme when the OS turns dark", () => {
    // Given light saved, the page open on a light OS
    const os = osIn("light")
    localStorage.setItem("theme", "light")
    renderWithProviders(<p>Page</p>)

    // When the OS turns dark
    os.turns("dark")

    // Then the page stays light
    expect(shownTheme()).toBe("light")
  })

  it("follows the OS as it turns dark when nothing is saved", () => {
    // Given nothing saved, the page open on a light OS
    const os = osIn("light")
    renderWithProviders(<p>Page</p>)

    // When the OS turns dark
    os.turns("dark")

    // Then the page is dark
    expect(shownTheme()).toBe("dark")
  })

  it("opens dark on a dark OS when nothing is saved", () => {
    // Given nothing saved, on a dark OS
    osIn("dark")

    // When the page opens
    renderWithProviders(<p>Page</p>)

    // Then it is dark
    expect(shownTheme()).toBe("dark")
  })

  it("opens light on a light OS when nothing is saved", () => {
    // Given nothing saved, on a light OS
    osIn("light")

    // When the page opens
    renderWithProviders(<p>Page</p>)

    // Then it is light
    expect(shownTheme()).toBe("light")
  })

  it("opens light when the user saved light, on a dark OS", () => {
    // Given light saved, on a dark OS
    osIn("dark")
    localStorage.setItem("theme", "light")

    // When the page opens
    renderWithProviders(<p>Page</p>)

    // Then it is light
    expect(shownTheme()).toBe("light")
  })

  it("opens dark when the user saved dark, on a light OS", () => {
    // Given dark saved, on a light OS
    osIn("light")
    localStorage.setItem("theme", "dark")

    // When the page opens
    renderWithProviders(<p>Page</p>)

    // Then it is dark
    expect(shownTheme()).toBe("dark")
  })
})

describe("switching the theme", () => {
  beforeEach(() => localStorage.setItem("theme", "light"))
  afterEach(() => localStorage.clear())

  it("holds the page's transitions while it switches, and lets them run again two frames later", async () => {
    // Given the page in light, its animation frames held until the test runs them
    const frames: FrameRequestCallback[] = []
    const held = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((frame) => frames.push(frame))
    onTestFinished(() => held.mockRestore())
    const nextFrame = () => frames.splice(0).forEach((frame) => frame(0))
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>)
    while (frames.length > 0) nextFrame()
    const root = document.documentElement.classList

    // When the user presses d, and the frames after it run
    await user.keyboard("d")
    const switching = [root.contains("theme-switching")]
    nextFrame()
    switching.push(root.contains("theme-switching"))
    nextFrame()
    switching.push(root.contains("theme-switching"))

    // Then the page is dark, its transitions held through the first frame and released at the second
    expect(theme()).toBe("dark")
    expect(switching).toEqual([true, true, false])
  })

  it("holds the transitions for two frames after the last of two quick switches", async () => {
    // Given the page in light, its animation frames held until the test runs them
    const frames: FrameRequestCallback[] = []
    const held = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((frame) => frames.push(frame))
    onTestFinished(() => held.mockRestore())
    const nextFrame = () => frames.splice(0).forEach((frame) => frame(0))
    const user = userEvent.setup()
    renderWithProviders(<p>Page</p>)
    while (frames.length > 0) nextFrame()
    const root = document.documentElement.classList

    // When the user presses d, then d again one frame later, and the frames after it run
    await user.keyboard("d")
    nextFrame()
    await user.keyboard("d")
    nextFrame()
    const switching = [root.contains("theme-switching")]
    nextFrame()
    switching.push(root.contains("theme-switching"))

    // Then the second switch's transitions are held through its first frame and released at its second
    expect(theme()).toBe("light")
    expect(switching).toEqual([true, false])
  })
})

describe("the D shortcut", () => {
  beforeEach(() => localStorage.setItem("theme", "light"))
  afterEach(() => localStorage.clear())

  it("leaves the theme alone while a menu is open", async () => {
    // Given the page in light, and a menu open with its first item focused
    const user = userEvent.setup()
    renderWithProviders(
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger>Row actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename</DropdownMenuItem>
          <DropdownMenuItem>Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
    expect(await screen.findByRole("menu")).toBeVisible()

    // When the user presses d, the menu's type-to-jump key
    await user.keyboard("d")

    // Then the page stays light
    expect(theme()).toBe("light")
  })

  it("leaves the theme alone while a select's list is open", async () => {
    // Given the page in light, and a select's list open
    const user = userEvent.setup()
    renderWithProviders(
      <Select defaultOpen>
        <SelectTrigger aria-label="Category">
          <SelectValue placeholder="Pick one" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="groceries">Groceries</SelectItem>
          <SelectItem value="dining">Dining out</SelectItem>
        </SelectContent>
      </Select>
    )
    expect(await screen.findByRole("listbox")).toBeVisible()

    // When the user presses d, the list's type-to-jump key
    await user.keyboard("d")

    // Then the page stays light
    expect(theme()).toBe("light")
  })

  it("leaves the theme alone while a dialog is open", async () => {
    // Given the page in light, and a dialog open with its button focused
    const user = userEvent.setup()
    renderWithProviders(
      <Dialog defaultOpen>
        <DialogContent showCloseButton={false}>
          <DialogTitle>Rename account</DialogTitle>
          <DialogDescription>The name shows in every list.</DialogDescription>
          <button type="button">Cancel</button>
        </DialogContent>
      </Dialog>
    )
    screen.getByRole("button", { name: "Cancel" }).focus()

    // When the user presses d
    await user.keyboard("d")

    // Then the page behind the dialog stays light
    expect(theme()).toBe("light")
  })

  it("leaves the theme alone while the user types in an editable region", async () => {
    // Given the page in light, and a plain-text editable region focused (jsdom computes no isContentEditable)
    const user = userEvent.setup()
    renderWithProviders(
      <div
        role="textbox"
        aria-label="Note"
        contentEditable="plaintext-only"
        tabIndex={0}
      />
    )
    const note = screen.getByRole("textbox", { name: "Note" })
    Object.defineProperty(note, "isContentEditable", { value: true })
    note.focus()

    // When the user types d
    await user.keyboard("d")

    // Then the page stays light
    expect(theme()).toBe("light")
  })

  it("leaves the theme alone while a chart in a dialog has focus", async () => {
    // Given the page in light, and a dialog open with a focusable chart focused
    const user = userEvent.setup()
    renderWithProviders(
      <Dialog defaultOpen>
        <DialogContent showCloseButton={false}>
          <DialogTitle>Spending by month</DialogTitle>
          <DialogDescription>Each bar is one month.</DialogDescription>
          <svg role="img" aria-label="Spending" tabIndex={0}>
            <rect width="10" height="10" />
          </svg>
        </DialogContent>
      </Dialog>
    )
    screen.getByRole("img", { name: "Spending" }).focus()

    // When the user presses d
    await user.keyboard("d")

    // Then the page behind the dialog stays light
    expect(theme()).toBe("light")
  })

  it("switches the theme for a d a script sends to the document", () => {
    // Given the page in light
    renderWithProviders(<p>Page</p>)

    // When a script sends d to the document, which is not an element
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "d", bubbles: true })
      )
    })

    // Then the page switches to dark
    expect(theme()).toBe("dark")
  })
})
