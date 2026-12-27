import { spawn } from "node:child_process"
import { once } from "node:events"
import { expect, it, onTestFinished } from "vitest"
import { alive } from "../e2e/support/alive.ts"

it("counts a process as gone once it has ended, though its parent never collects it", async () => {
  // Given a child that runs until its input closes, and a parent that never collects it
  const parent = spawn(
    "sh",
    ["-c", "exec 3<&0; cat <&3 & echo $!; exec 3<&-; exec tail -f /dev/null"],
    { stdio: ["pipe", "pipe", "ignore"] }
  )
  onTestFinished(() => void parent.kill())
  const [line] = await once(parent.stdout, "data")
  const child = Number(String(line))
  expect(alive(child)).toBe(true)

  // When the child's input closes, so it ends
  parent.stdin.end()

  // Then it is soon counted as gone, while its parent still runs
  await expect.poll(() => alive(child)).toBe(false)
  expect(alive(parent.pid!)).toBe(true)
})
