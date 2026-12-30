import { readFileSync } from "node:fs"

/** The kernel's PF_EXITING: set from the moment a process starts to end. */
const EXITING = 0x4

/** Whether [pid] has ended or is ending, though its parent hasn't collected it. Read from /proc, so on Linux only. */
const ending = (pid: number) => {
  if (process.platform !== "linux") return false
  const stat = readFileSync(`/proc/${pid}/stat`, "utf8")
  // The name in parentheses may hold spaces; the flags are the seventh field after it.
  const flags = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[6])
  return (flags & EXITING) !== 0
}

/** Whether [pid] is a process still running. One that ended still takes a signal until its parent collects it. */
export const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return !ending(pid)
  } catch {
    return false
  }
}

/** Kills [pid], if it still runs. A negative number is a process group, as for `process.kill`. */
export const kill = (pid: number) => {
  try {
    process.kill(pid, "SIGKILL")
  } catch {
    // Gone already.
  }
}
