import { within } from "@testing-library/react"

/** The cell of [row] under the column header named [name], in a native table. */
export function cellIn(row: HTMLElement, name: string) {
  const header = within(row.closest("table")!).getByRole("columnheader", {
    name,
  }) as HTMLTableCellElement
  return (row as HTMLTableRowElement).cells[header.cellIndex]
}
