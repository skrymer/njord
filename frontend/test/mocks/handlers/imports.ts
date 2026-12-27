import { HttpResponse } from "msw"

import type { Import } from "@/api/generated"
import {
  handleImportFile,
  handleListImports,
  handleUndoImport,
} from "@/api/generated/msw.gen"

import { problem } from "../responses"
import { everyday } from "./accounts"

/** The baseline user's one earlier Import. */
export const firstImport: Import = {
  id: 1,
  importedAt: "2026-12-10T09:30:00Z",
  fileName: "everyday-december.csv",
  account: everyday,
  added: 42,
  skipped: 7,
  status: "IMPORTED",
  undoable: true,
}

/**
 * Any file sent as multipart's `file` part into Everyday is imported, adding 3 rows and skipping 2. As the backend
 * does, it refuses a request without a file or with an Account id that isn't a number (400), and
 * refuses one for an Account it doesn't know (404), in the backend's words.
 */
async function importOf(request: Request, accountId: string, id: number) {
  if (!/^\d+$/.test(accountId)) {
    return problem(400)
  }
  if (Number(accountId) !== everyday.id) {
    return problem(404, `No Account ${accountId}`)
  }
  const file = (await request.formData()).get("file")
  if (!(file instanceof File)) {
    return problem(400)
  }
  return {
    ...firstImport,
    id,
    importedAt: "2026-12-16T01:00:00Z",
    fileName: file.name,
    added: 3,
    skipped: 2,
  } satisfies Import
}

/**
 * The Import of [imports] with this id, undone and kept in its place there. As the backend does, it refuses an
 * id that isn't a number (400), one it doesn't know (404), and an Import that is refused or already
 * undone (409), in the backend's words.
 */
function undoIn(imports: Import[], importId: string) {
  if (!/^\d+$/.test(importId)) return problem(400)
  const index = imports.findIndex(({ id }) => id === Number(importId))
  if (index < 0) return problem(404, `No Import ${importId}`)
  const found = imports[index]
  if (found.status === "REFUSED") {
    return problem(
      409,
      `Import ${importId} was refused, so there is nothing to undo`
    )
  }
  if (found.status === "UNDONE") {
    return problem(409, `Import ${importId} is already undone`)
  }
  imports[index] = { ...found, status: "UNDONE", undoable: false }
  return HttpResponse.json(imports[index])
}

/** A backend holding [imports], newest first, in which an undone one keeps its place. */
export function importsThatUndo(imports: Import[]) {
  return [
    handleListImports(() => HttpResponse.json(imports)),
    handleUndoImport(({ params }) => undoIn(imports, params.importId)),
  ]
}

/**
 * A backend whose Imports grow: each new Import, as [outcome] makes it, is listed first, newest
 * first as the backend lists them. For a test that imports a file and reads the list again.
 */
export function importsThatGrow(
  outcome: (imported: Import) => Import = (imported) => imported
) {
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
      const created = outcome(imported)
      imports.unshift(created)
      return HttpResponse.json(created, { status: 201 })
    }),
  ]
}

/** The reason the backend gives for another bank's export, refused at its header. */
export const otherBankReason =
  'Row 1: the header ""Date","Memo","Debit","Total"" isn\'t CommBank\'s'

/** An earlier Import of another bank's export into Everyday, which the backend refused. */
export const refusedImport: Import = {
  ...firstImport,
  id: 3,
  importedAt: "2026-12-12T08:00:00Z",
  fileName: "other-bank.csv",
  added: 0,
  skipped: 0,
  status: "REFUSED",
  undoable: false,
  reason: otherBankReason,
}

/**
 * A backend that refuses every file as another bank's export: the Import is created, Refused, with
 * nothing added, and listed first, as the backend lists it.
 */
export function importsThatRefuse() {
  return importsThatGrow((imported) => ({
    ...imported,
    added: 0,
    skipped: 0,
    status: "REFUSED",
    undoable: false,
    reason: otherBankReason,
  }))
}

/** The reason the backend gives for a file whose balance doesn't continue from the Account's. */
export const mismatchReason =
  "The balance at 12 Dec 2026 should be $105.00, but the file says $800.00. The file may be another Account's, or transactions may be missing."

/** An earlier Import of a Saver's export into Everyday by mistake, which the backend flagged. */
export const flaggedImport: Import = {
  ...firstImport,
  id: 4,
  importedAt: "2026-12-13T08:00:00Z",
  fileName: "saver-december.csv",
  added: 5,
  skipped: 0,
  status: "FLAGGED",
  reason: mismatchReason,
}

/** An earlier Import into Everyday that the backend flagged and the user then undid. */
export const undoneImport: Import = {
  ...flaggedImport,
  id: 5,
  importedAt: "2026-12-14T08:00:00Z",
  fileName: "undone-december.csv",
  status: "UNDONE",
  undoable: false,
}

/**
 * A backend that flags every file as one whose balance doesn't continue from the Account's: its rows
 * are added all the same.
 */
export function importsThatFlag() {
  return importsThatGrow((imported) => ({
    ...imported,
    status: "FLAGGED",
    reason: mismatchReason,
  }))
}

export const importHandlers = [
  handleListImports({ body: [firstImport] }),
  handleImportFile(async ({ request, params }) => {
    const imported = await importOf(request, params.accountId, 2)
    if (imported instanceof Response) return imported
    return HttpResponse.json(imported, { status: 201 })
  }),
  handleUndoImport(({ params }) => undoIn([firstImport], params.importId)),
]
