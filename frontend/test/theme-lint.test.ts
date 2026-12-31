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
  // The first text linted loads the whole config, which takes a busy machine more than a test's own five seconds.
  beforeAll(() => lint(""), 60_000)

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
    ["after a returned template's \\n", "const x = () => `flex\\ntext-sm`"],
    [
      "in a tagged template with a broken escape",
      "const x = () => String.raw`\\u text-sm`",
    ],
    ["in a returned fallback", `const x = (a?: string) => a || "text-sm"`],
    ["in a returned map", `const x = () => ({ day: "text-sm" })`],
    ["as a returned corner's variant", `const x = () => "md:rounded"`],
    ["passed to a function", `const x = () => <X tone={tone("text-sm")} />`],
    ["in an attribute of any name", `const x = () => <X tone="text-sm" />`],
    [
      "in a spread attribute",
      `const x = () => <X {...{ className: "text-sm" }} />`,
    ],
    ["in a map taken apart", `const { x } = { x: "text-sm" }`],
    [
      "assigned later",
      `let x = ""\nexport const set = () => { x = "text-sm" }`,
    ],
    ["in a class's field", `class x { size = "text-sm" }`],
    ["in a returned list", `const x = () => ["text-sm"]`],
    ["in a returned sum", `const x = (a: string) => "text-sm " + a`],
    [
      "in a returned map marked as const",
      `const x = () => ({ day: "text-sm" }) as const`,
    ],
    [
      "in a returned template's choice",
      'const x = (a: number) => `p-2 ${a > 0 ? "text-sm" : ""}`',
    ],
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

  it("refuses the same classes returned as in a className, whatever comes before and after", async () => {
    // Given every utility below, behind each variant, important, negative and neither
    const variants = ["", "md:", "dark:hover:", "data-[state=open]:", "[&_a]:"]
    const utilities = [
      ...["bg-red-500", "border-t-black", "fill-white/50", "text-9xl"],
      ...["text-sm/6", "text-base!", "font-bold", "rounded-t-3xl", "w-[13px]"],
      ...["grid-cols-[1fr_auto]", "mt-[3px]", "[mask:none]", "bg-(--x)"],
      ...["[--chart-1:red]", "[--Size:1px]", "[--größe:1px]"],
      ...["fill-(color:--x)", "bg-primary/(--x)", "bg-card", "text-title"],
      ...["font-heading", "rounded-lg", "tabular-nums", "p-2"],
    ]
    const classes = variants.flatMap((variant) =>
      ["", "!", "-"].flatMap((sign) =>
        utilities.map((utility) => variant + sign + utility)
      )
    )

    // When each is linted, a line of its own, as a className and in what a function returns
    const refused = async (line: (name: string) => string) => {
      const code = `export const x = () => [\n${classes.map(line).join("\n")}\n]\n`
      const [result] = await eslint.lintText(code, { filePath: "src/x.tsx" })
      const lines = result.messages
        .filter(({ ruleId }) => ruleId?.endsWith("/no-restricted-classes"))
        .map(({ line }) => classes[line - 2])
      return [...new Set(lines)]
    }
    const asClassName = await refused((name) => `<X className="${name}" />,`)
    const returned = await refused((name) => `"${name}",`)

    // Then the same ones are refused, and they are some of them, not all
    expect(returned).toEqual(asClassName)
    expect(asClassName).toContain("md:text-9xl")
    expect(asClassName).not.toContain("md:bg-card")
  })

  it("takes text that is no class", async () => {
    // Given words that read like a class only in part, returned, passed on and in an attribute
    const code = `export const x = () => [
      say("Amounts are rounded to whole dollars", "Amount [AUD]"),
      document.querySelector("[data-slot=alert] a[href]"),
      <X label="Pick a month [optional]" />,
      "/api/x?ids[]=1",
      "Imported at [10:30]",
      "yyyy-MM-dd [HH:mm]",
    ]\n`

    // When they are linted
    const [result] = await eslint.lintText(code, { filePath: "src/x.tsx" })

    // Then the styling rules refuse none of them
    const rules = result.messages.map(({ ruleId }) => ruleId?.split("/")[1])
    expect(rules).not.toContain("no-restricted-classes")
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
