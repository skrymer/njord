/// <reference types="node" />
import { Blob as NodeBlob, File as NodeFile } from "node:buffer"

// For a test that uploads a file. Vitest 5.1's jsdom compat Request rebuilds a jsdom FormData for
// Node's fetch, and loses each file's name and bytes on the way, so the test sends in Node's own
// types, end to end.
globalThis.Request = Object.getPrototypeOf(Request) as typeof Request
globalThis.Blob = NodeBlob as unknown as typeof Blob
globalThis.File = NodeFile as unknown as typeof File
globalThis.FormData = (
  await new Response("", {
    headers: { "content-type": "application/x-www-form-urlencoded" },
  }).formData()
).constructor as typeof FormData
