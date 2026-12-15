import { HttpResponse } from "msw"

import type { Import } from "@/api/generated"
import { handleImportFile, handleListImports } from "@/api/generated/msw.gen"

import { everyday } from "./accounts"

/** The baseline user's one earlier Import. */
export const firstImport: Import = {
  id: 1,
  importedAt: "2026-12-10T09:30:00Z",
  fileName: "everyday-december.csv",
  account: everyday,
  added: 42,
  status: "IMPORTED",
}

/**
 * Any file sent as multipart's `file` part is imported into Everyday, adding 3 rows; a request
 * without one is refused, as the backend refuses it.
 */
async function importOf(request: Request, id: number) {
  const file = (await request.formData()).get("file")
  if (!(file instanceof File)) {
    return undefined
  }
  return {
    ...firstImport,
    id,
    importedAt: "2026-12-16T01:00:00Z",
    fileName: file.name,
    added: 3,
  } satisfies Import
}

const noFile = () => HttpResponse.json({ message: "No file" }, { status: 400 })

/**
 * A backend whose Imports grow: each new Import is listed first, newest first as the backend
 * lists them. For a test that imports a file and reads the list again.
 */
export function importsThatGrow() {
  const imports: Import[] = [firstImport]
  return [
    handleListImports(() => HttpResponse.json(imports)),
    handleImportFile(async ({ request }) => {
      const imported = await importOf(request, imports.length + 1)
      if (!imported) return noFile()
      imports.unshift(imported)
      return HttpResponse.json(imported, { status: 201 })
    }),
  ]
}

export const importHandlers = [
  handleListImports({ body: [firstImport] }),
  handleImportFile(async ({ request }) => {
    const imported = await importOf(request, 2)
    if (!imported) return noFile()
    return HttpResponse.json(imported, { status: 201 })
  }),
]
