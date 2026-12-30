import { format, parse, parseISO } from "date-fns"

/** A day as the API sends it, `yyyy-MM-dd`, as the user reads it: "3 Dec 2026". */
export function dayName(date: string) {
  return format(parseISO(date), "d MMM yyyy")
}

/** A month as the API sends it, `yyyy-MM`, as a date. */
export function dateOf(month: string) {
  return parse(month, "yyyy-MM", new Date())
}

/** A month as the API sends it, `yyyy-MM`, as the user reads it: "December 2026". */
export function monthName(month: string) {
  return format(dateOf(month), "MMMM yyyy")
}
