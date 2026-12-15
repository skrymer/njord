import * as React from "react"

/**
 * A labelled variant × state grid. A raw table rather than ui/table: the cells need a spaced grid,
 * not hairline rows.
 */
export function StateMatrix<Row extends string>({
  rows,
  states,
  render,
}: {
  rows: readonly Row[]
  states: readonly string[]
  render: (row: Row, state: string) => React.ReactNode
}) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-separate border-spacing-x-2 border-spacing-y-3">
        <thead>
          <tr>
            <th />
            {states.map((state) => (
              <th
                key={state}
                scope="col"
                className="text-left font-mono text-caption text-muted-foreground"
              >
                {state}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row}>
              <th
                scope="row"
                className="pr-4 text-left font-mono text-caption text-muted-foreground"
              >
                {row}
              </th>
              {states.map((state) => (
                <td key={state}>{render(row, state)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Props that pin [state] on a component without interaction, through the theme's data-preview variants. */
export function previewState(state: string) {
  if (state === "disabled") {
    return { disabled: true }
  }
  if (state === "invalid") {
    return { "aria-invalid": true }
  }
  if (["hover", "focus", "active"].includes(state)) {
    return { "data-preview": state }
  }
  return {}
}
