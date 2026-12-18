import userEvent from "@testing-library/user-event"
import { screen } from "@testing-library/react"
import { onTestFinished } from "vitest"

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
})
