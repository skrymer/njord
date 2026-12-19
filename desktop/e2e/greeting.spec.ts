import { expect, mainWindow, test } from "./support/app.ts"
import { backendUrl, generatedKey, mcp, openedSession } from "./support/mcp.ts"

// The starter example's own test: the greeting endpoint and its MCP tool. njord replaced the
// starter screen, so only the backend half is left; this goes when the example does. What every
// app keeps, whatever its screens and endpoints, is app.spec.ts's.
test("an agent with the API key calls the example's greet tool, getting what the REST endpoint answers", async ({
  app,
}) => {
  // Given the app launched on a data folder of its own, its main window showing
  await mainWindow(app)

  // When an agent with an API key lists the MCP tools, and calls the example's, greet
  const key = await generatedKey(app)
  const session = await openedSession(key)
  const listed = await mcp({ id: 2, method: "tools/list" }, key, session)
  const called = await mcp(
    {
      id: 3,
      method: "tools/call",
      params: { name: "greet", arguments: { name: "Ada" } },
    },
    key,
    session
  )

  // Then greet is listed, and its answer is the REST endpoint's for the same name
  expect(
    listed.answer.result.tools.map(({ name }: { name: string }) => name)
  ).toContain("greet")
  expect(called.answer.result.isError).toBeFalsy()
  const rest = await fetch(backendUrl("/api/greetings?name=Ada"), {
    headers: { Authorization: `Bearer ${key}` },
  })
  expect(JSON.parse(called.answer.result.content[0].text)).toEqual(
    await rest.json()
  )
})
