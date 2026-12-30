import { readFileSync } from "node:fs"

import { ESLint } from "eslint"

const eslint = new ESLint()

/** What the frontend's lint says of a component in src/ whose class is [className]. */
async function lint(className: string) {
  const [result] = await eslint.lintText(
    `export function X() {\n  return <div className="${className}" />\n}\n`,
    { filePath: "src/x.tsx" }
  )
  return result.messages.map(({ message }) => message.split(":")[0])
}

describe("the frontend's lint", () => {
  it.each([
    ["a stock colour", "bg-red-500", "A stock Tailwind colour"],
    ["a stock text size", "text-sm", "A stock Tailwind text size"],
    ["a stock weight", "font-bold", "A stock Tailwind font weight"],
    [
      "an arbitrary value",
      "w-[13px]",
      "An arbitrary value restates what the theme should name",
    ],
  ])("refuses %s", async (_, className, message) => {
    // Given a component styled with it

    // When it is linted
    const messages = await lint(className)

    // Then the lint refuses it, saying which rule it breaks
    expect(messages).toEqual([message])
  })

  it.each([
    ["in a constant", `const x = "text-sm"`],
    ["in a map", `const x: Record<string, string> = { in: "text-sm" }`],
    [
      "in another attribute",
      `const x = () => <X headingClassName="text-sm" />`,
    ],
    [
      "in an attribute's map",
      `const x = () => <X classNames={{ day: "text-sm" }} />`,
    ],
    ["as Tailwind's shorthand", `const x = () => <div className="w-(--x)" />`],
    [
      "as a parameter's default",
      `const x = ({ className = "text-sm" }) => <X className={className} />`,
    ],
    [
      "in what a function returns",
      `function x(a: number) { return a > 0 ? "text-sm" : "" }`,
    ],
    [
      "in what an arrow function returns",
      `const x = (a: number) => (a > 0 ? "text-sm" : "")`,
    ],
    ["in a returned template", "const x = (a: string) => `text-sm ${a}`"],
    ["in a returned fallback", `const x = (a?: string) => a || "text-sm"`],
    ["in a returned map", `const x = () => ({ day: "text-sm" })`],
    [
      "as the shorthand with its kind",
      `const x = () => <div className="fill-(color:--x)" />`,
    ],
    [
      "as the shorthand of an opacity",
      `const x = () => <div className="bg-primary/(--x)" />`,
    ],
  ])("refuses a value not the theme's %s", async (_, code) => {
    // Given a component that styles through it

    // When it is linted
    const [result] = await eslint.lintText(`${code}\nexport default x\n`, {
      filePath: "src/x.tsx",
    })

    // Then the lint refuses that one class
    const rules = result.messages.map(({ ruleId }) => ruleId?.split("/")[1])
    expect(rules).toEqual(["no-restricted-classes"])
  })

  it("takes the radius steps the theme defines, and refuses the others", async () => {
    // Given the steps src/index.css defines, of all Tailwind has
    const theme = readFileSync("src/index.css", "utf8")
    const steps = ["xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"]
    const defined = steps.filter((step) => theme.includes(`--radius-${step}:`))

    // When a component with each step is linted
    const messages = await Promise.all(
      steps.map((step) => lint(`rounded-${step}`))
    )

    // Then only the theme's own pass
    const taken = steps.filter((_, i) => messages[i].length === 0)
    expect(taken).toEqual(defined)
  })
})
