import "../test/node-uploads"

import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { handleListAccounts, handleMoneyInOut } from "@/api/generated/msw.gen"

import { server } from "../test/mocks/node"
import { backendUnavailable } from "../test/mocks/responses"
import { renderWithProviders } from "../test/render"
import { App } from "./App"

it("opens on the workspace: a sidebar with the screens and the user's Accounts", async () => {
  // Given the app opened at /, as the shell loads it, for a user with an Everyday Account
  window.history.pushState({}, "", "/")
  // When it renders
  renderWithProviders(<App />)
  // Then the sidebar links Money in & out and Imports, and lists the Accounts
  const sidebar = await screen.findByRole("navigation", { name: "Workspace" })
  expect(
    within(sidebar).getByRole("link", { name: "Money in & out" })
  ).toBeVisible()
  expect(within(sidebar).getByRole("link", { name: "Imports" })).toBeVisible()
  expect(await within(sidebar).findByText("Everyday")).toBeVisible()
})

it("lists no Account in the sidebar while the Accounts can't load", async () => {
  // Given the Accounts won't load
  server.use(handleListAccounts(() => backendUnavailable()))
  window.history.pushState({}, "", "/imports")

  // When the app opens
  renderWithProviders(<App />)

  // Then the sidebar holds the screens and no Account, only the Accounts' Retry
  const sidebar = await screen.findByRole("navigation", { name: "Workspace" })
  await screen.findByRole("alert", { name: "The Accounts couldn't load" })
  expect(
    within(sidebar)
      .getAllByRole("link")
      .map((link) => link.textContent)
  ).toEqual(["Money in & out", "Imports"])
  expect(
    within(sidebar)
      .queryAllByRole("button")
      .map((button) => button.getAttribute("aria-label"))
  ).toEqual(["Retry the Accounts"])
})

it("says on the Imports screen that the Accounts couldn't load, and lists them once a retry succeeds", async () => {
  // Given a backend that fails the first read of the Accounts and answers the next
  let reads = 0
  server.use(
    handleListAccounts(() => (reads++ === 0 ? backendUnavailable() : undefined))
  )
  window.history.pushState({}, "", "/imports")
  const user = userEvent.setup()

  // When the app opens
  renderWithProviders(<App />)

  // Then the screen says the Accounts couldn't load
  await waitFor(() =>
    expect(
      screen.queryAllByRole("alert").map((alert) => alert.textContent)
    ).toEqual([expect.stringContaining("The Accounts couldn't load")])
  )

  // And a retry lists them in the sidebar
  await user.click(screen.getByRole("button", { name: "Retry" }))
  const sidebar = screen.getByRole("navigation", { name: "Workspace" })
  expect(await within(sidebar).findByText("Everyday")).toBeVisible()
})

it("retries the Accounts from the sidebar's mark, on a screen with no Accounts banner", async () => {
  // Given a backend that fails the first read of the Accounts and answers the next
  let reads = 0
  server.use(
    handleListAccounts(() => (reads++ === 0 ? backendUnavailable() : undefined))
  )
  window.history.pushState({}, "", "/")
  const user = userEvent.setup()

  // When the app opens on Money in & out and the user retries from the sidebar
  renderWithProviders(<App />)
  const sidebar = await screen.findByRole("navigation", { name: "Workspace" })
  await user.click(
    await within(sidebar).findByRole("button", { name: "Retry the Accounts" })
  )

  // Then the sidebar lists them, its mark gone
  expect(await within(sidebar).findByText("Everyday")).toBeVisible()
  expect(within(sidebar).queryAllByRole("img")).toEqual([])
})

it("leaves the sidebar's Accounts as they were when Money in & out's error is retried", async () => {
  // Given December listed, then an Import whose re-read of the months fails
  window.history.pushState({}, "", "/")
  const user = userEvent.setup()
  renderWithProviders(<App />)
  const sidebar = await screen.findByRole("navigation", { name: "Workspace" })
  await within(sidebar).findByText("Everyday")
  await screen.findByRole("cell", { name: "Rent" })
  server.use(handleMoneyInOut(() => backendUnavailable(), { once: true }))
  await user.click(screen.getByRole("button", { name: "Import CSV" }))
  const dialog = await screen.findByRole("dialog", { name: "Import CSV" })
  await user.upload(
    within(dialog).getByLabelText("CommBank CSV file"),
    new File(["x"], "statement.csv", { type: "text/csv" })
  )
  await user.click(within(dialog).getByRole("combobox", { name: "Account" }))
  await user.click(await screen.findByRole("option", { name: "Everyday" }))
  await user.click(within(dialog).getByRole("button", { name: "Import" }))
  await within(dialog).findByRole("status", { name: "Imported" })
  await user.keyboard("{Escape}")
  const alert = await screen.findByRole("alert", {
    name: "Money in & out couldn't load",
  })
  await within(sidebar).findByText("Everyday")

  // When the Accounts would now fail, and the user retries from the screen's error
  server.use(handleListAccounts(() => backendUnavailable()))
  await user.click(within(alert).getByRole("button", { name: "Retry" }))
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  )
  await screen.findByRole("cell", { name: "Rent" })

  // Then the sidebar still lists the Accounts, with no mark
  expect(within(sidebar).getByText("Everyday")).toBeVisible()
  expect(within(sidebar).queryAllByRole("img")).toEqual([])
})

it("marks the sidebar's Accounts heading while the Accounts can't load", async () => {
  // Given the Accounts won't load
  server.use(handleListAccounts(() => backendUnavailable()))
  window.history.pushState({}, "", "/imports")

  // When the app opens
  renderWithProviders(<App />)

  // Then, once the screen says so, the sidebar's Accounts heading carries a mark saying they
  // couldn't load
  await screen.findByRole("alert", { name: "The Accounts couldn't load" })
  const sidebar = screen.getByRole("navigation", { name: "Workspace" })
  expect(
    within(sidebar)
      .queryAllByRole("img")
      .map((mark) => mark.getAttribute("aria-label"))
  ).toEqual(["The Accounts couldn't load"])
})

it("marks nothing on the sidebar's Accounts heading once the Accounts load", async () => {
  // Given the user's Accounts, which load
  window.history.pushState({}, "", "/imports")

  // When the app opens and lists them
  renderWithProviders(<App />)
  const sidebar = await screen.findByRole("navigation", { name: "Workspace" })
  await within(sidebar).findByText("Everyday")

  // Then the Accounts heading carries no mark
  expect(within(sidebar).queryAllByRole("img")).toEqual([])
})

it("opens on the Money in & out screen at /", async () => {
  // Given the app opened at /
  window.history.pushState({}, "", "/")
  // When it renders
  renderWithProviders(<App />)
  // Then the Money in & out screen is shown, and its sidebar link is the current one
  expect(
    await screen.findByRole("heading", { level: 1, name: "Money in & out" })
  ).toBeVisible()
  expect(window.location.pathname).toBe("/")
  const sidebar = screen.getByRole("navigation", { name: "Workspace" })
  expect(
    within(sidebar).getByRole("link", { name: "Money in & out" })
  ).toHaveAttribute("aria-current", "page")
})

it("shows the design system at /design, section by section", async () => {
  // Given the app opened at /design, and jsdom's missing 2D canvas quietened for the contrast
  // checks, which then measure nothing
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null)
  window.history.pushState({}, "", "/design")
  // When it renders
  renderWithProviders(<App />)
  // Then the design page is shown with each of its sections
  expect(
    // The page is its own chunk, which a cold run takes a few seconds to transform.
    await screen.findByRole(
      "heading",
      { level: 1, name: "njord design system" },
      { timeout: 10_000 }
    )
  ).toBeVisible()
  for (const section of [
    "Foundations",
    "Actions",
    "Inputs",
    "Navigation",
    "Data display",
    "Feedback",
    "Overlays",
    "Do and don't",
    "Example screen",
  ]) {
    expect(
      screen.getByRole("heading", { level: 2, name: section })
    ).toBeVisible()
  }
  window.history.pushState({}, "", "/")
})
