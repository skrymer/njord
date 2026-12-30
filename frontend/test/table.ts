import { screen, within } from "@testing-library/react"

/** The row [name] matches, once it is on the screen. */
export function rowOf(name: RegExp) {
  return screen.findByRole<HTMLTableRowElement>("row", { name })
}

/** The cell of [row] under the column header named [name], in a native table. */
export function cellIn(row: HTMLElement, name: string) {
  const header = within(row.closest("table")!).getByRole("columnheader", {
    name,
  }) as HTMLTableCellElement
  return (row as HTMLTableRowElement).cells[header.cellIndex]
}
