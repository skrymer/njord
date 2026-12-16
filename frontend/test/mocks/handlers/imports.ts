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
 * Any file sent as multipart's `file` part into Everyday is imported, adding 3 rows. As the backend
 * does, it refuses a request without a file or with an Account id that isn't a number (400), and
 * refuses one for an Account it doesn't know (404), in the backend's words.
 */
async function importOf(request: Request, accountId: string, id: number) {
  if (!/^\d+$/.test(accountId)) {
    return HttpResponse.json({ message: "Bad request" }, { status: 400 })
  }
  if (Number(accountId) !== everyday.id) {
    return HttpResponse.json(
      { status: 404, detail: `No Account ${accountId}` },
      { status: 404 }
    )
  }
  const file = (await request.formData()).get("file")
  if (!(file instanceof File)) {
    return HttpResponse.json({ message: "No file" }, { status: 400 })
  }
  return {
    ...firstImport,
    id,
    importedAt: "2026-12-16T01:00:00Z",
    fileName: file.name,
    added: 3,
  } satisfies Import
}

/**
 * A backend whose Imports grow: each new Import is listed first, newest first as the backend
 * lists them. For a test that imports a file and reads the list again.
 */
export function importsThatGrow() {
  const imports: Import[] = [firstImport]
  return [
    handleListImports(() => HttpResponse.json(imports)),
    handleImportFile(async ({ request, params }) => {
      const imported = await importOf(
        request,
        params.accountId,
        imports.length + 1
      )
      if (imported instanceof Response) return imported
      imports.unshift(imported)
      return HttpResponse.json(imported, { status: 201 })
    }),
  ]
}

export const importHandlers = [
  handleListImports({ body: [firstImport] }),
  handleImportFile(async ({ request, params }) => {
    const imported = await importOf(request, params.accountId, 2)
    if (imported instanceof Response) return imported
    return HttpResponse.json(imported, { status: 201 })
  }),
]
