import userEvent from "@testing-library/user-event"
import { screen } from "@testing-library/react"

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
