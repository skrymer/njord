import { ESLint } from "eslint"

const eslint = new ESLint()

/** What the frontend's lint says of a schema built with z from [source], in the file at [filePath]. */
async function lint(source: string, filePath = "src/x.ts") {
  const [result] = await eslint.lintText(
    `import { z } from "${source}"\n\nexport const schema = z.object({})\n`,
    { filePath }
  )
  return result.messages.map(({ ruleId }) => ruleId)
}

describe("the frontend's lint of Zod", () => {
  // The first text linted loads the whole config, which takes a busy machine more than a test's own five seconds.
  beforeAll(() => lint("@/lib/zod"), 60_000)

  it.each(["zod", "zod/mini"])(
    "refuses z from %s, where it may still generate code",
    async (source) => {
      // When a schema's file that imports it from there is linted
      const rules = await lint(source)

      // Then the lint refuses the import
      expect(rules).toEqual(["no-restricted-imports"])
    }
  )

  it.each([
    ["z from lib/zod", "@/lib/zod", "src/x.ts"],
    ["lib/zod itself taking it from zod", "zod", "src/lib/zod.ts"],
  ])("allows %s", async (_, source, filePath) => {
    // When the file is linted
    const rules = await lint(source, filePath)

    // Then the lint says nothing
    expect(rules).toEqual([])
  })
})
