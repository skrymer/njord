import { cn } from "./utils"

it("lets a type-scale step replace a component's base text size", () => {
  // Given a component's base size, When a caller passes a step of the type scale
  const merged = cn("rounded-xl text-sm", "text-caption")
  // Then only the scale's step is kept
  expect(merged).toBe("rounded-xl text-caption")
})

it("lets the strong weight replace a component's base weight", () => {
  // Given a component's base weight, When a caller passes the theme's strong weight
  const merged = cn("rounded-xl font-medium", "font-strong")
  // Then only the strong weight is kept
  expect(merged).toBe("rounded-xl font-strong")
})
