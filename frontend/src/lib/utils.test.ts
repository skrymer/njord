import { cn } from "./utils"

it("lets a type-scale step replace a component's base text size", () => {
  // Given a component's base size, When a caller passes a step of the type scale
  const merged = cn("rounded-xl text-sm", "text-caption")
  // Then only the scale's step is kept
  expect(merged).toBe("rounded-xl text-caption")
})
