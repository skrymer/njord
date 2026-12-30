# njord design

A calm, data-dense finance tool for one person, opened often to read numbers. The design gets out
of the way of the figures: neutral surfaces, one accent, hairlines instead of shadows, and amounts
that line up.

## Overview

- **Personality:** quiet, precise, trustworthy. Closer to a well-set ledger than a dashboard with a
  marketing gloss.
- **Density:** compact. 32px controls, 8px radius on controls, tables with 36px rows, generous only
  around page headings.
- **Signature:** money in a tabular figure, coloured by its direction, never shouted.
- **Platform:** desktop only, in the Electron shell. Layouts target windows 1024px wide and up,
  the narrowest the app's window goes. A list's scrollbar takes some of that. Nothing is designed
  for phones.
- **Live reference:** the design page renders every token and component below. In the app,
  Settings ▸ Design page opens it in a window of its own, and `just frontend` serves it at
  `http://localhost:24508/design`.

## Logo

A rune in gold on dark blue, inside a ring. In the app it is quiet: the rune alone, in the text's
colour. Outside the app, where njord stands among other programs, it has its colours. Settled from
mock-ups on #112, 2026-12-31.

- **Wordmark:** the rune at 24px beside "njord" in `text-section-title`, heading the sidebar. It
  takes the name's own colour, so it follows light and dark mode. The name is what a screen reader
  reads; the rune is decoration. It is a drawing in the code (`Wordmark`), never a picture file.
- **App icon:** the colour logo cropped to its ring, with rounded corners. The launcher, the dock,
  njord's windows and the browser tab have it. The crop keeps the rune larger than the whole logo
  does at 32px and below. A drawing without the ring was turned down: it lost the logo's own look.
- **Splash:** the gold rune centred on dark blue, over the whole 630 × 360 window, with one line of
  text near the bottom that says what njord is doing: "Starting njord…", or "Upgrading your data
  to PostgreSQL N…". No name on the image, since the text has it, and no strip behind the text.
  The text is `#d9e2ec`, over 10:1 on the image. The window is `#0c1e32` behind the image, and
  stays hidden until both are painted. It looks the same in light and dark mode. These two colours are the
  splash's own, outside the tokens below, since the Electron shell draws it before the app loads.
- **The other windows of the shell**, for a failure and for the API key, stay plain.

## Colors

Neutral surfaces on a cool grey, one accent for actions and focus, and semantic money colours.
Every colour is a role; components use the role, never a raw value.

| Role      | Token                        | Light                                 | Dark                  | Use                                                            |
| --------- | ---------------------------- | ------------------------------------- | --------------------- | -------------------------------------------------------------- |
| Canvas    | `background`                 | near-white                            | near-black, not pure  | The page floor                                                 |
| Ink       | `foreground`                 | near-black                            | near-white            | Body text, figures                                             |
| Card      | `card`                       | white                                 | one step above canvas | Cards, table surfaces                                          |
| Muted     | `muted` / `muted-foreground` | soft grey / mid grey                  |                       | Bands, secondary text, captions                                |
| Accent    | `primary`                    | muted teal-blue                       | lighter teal-blue     | The one primary action per view, focus ring, selected state    |
| Hairline  | `border` / `input`           | light grey                            | white at 10–15%       | Card edges, table rules, field outlines                        |
| Money in  | `money-in`                   | muted green                           | lighter muted green   | Income, positive net                                           |
| Money out | `money-out`                  | muted rose                            | lighter muted rose    | Spending, negative net                                         |
| Transfer  | `muted-foreground`           |                                       |                       | A transfer between the user's own accounts: neither in nor out |
| Flagged   | `warning`                    | amber                                 | lighter amber         | A flagged import, a reconciliation mismatch                    |
| Success   | `success`                    | muted green                           | lighter muted green   | An import or action that worked; never an amount               |
| Error     | `destructive`                | red                                   | lighter red           | Validation errors, destructive actions                         |
| Charts    | `chart-1`…`chart-5`          | accent first, then distinct calm hues |                       | Series in charts; in and out use the money colours             |

## Typography

One family, Geist, with Geist Mono for codes and identifiers. Figures use tabular numerals
everywhere a number can sit above another.

| Token                | Spec                        | Use                                              |
| -------------------- | --------------------------- | ------------------------------------------------ |
| `text-page-title`    | 20px / 28px / 600 / -0.01em | The page heading                                 |
| `text-section-title` | 15px / 22px / 600           | Card and section headings                        |
| `text-body`          | 14px / 20px / 400           | Body text, table cells                           |
| `text-label`         | 13px / 18px / 500           | Field labels, column headers                     |
| `text-caption`       | 12px / 16px / 400           | Hints, timestamps, footnotes                     |
| `text-figure-lg`     | 28px / 32px / 600 / tabular | The headline figure of a card (this month's net) |
| `text-figure`        | 14px / 20px / 500 / tabular | An amount in a table or list                     |
| `font-strong`        | 600, on any step            | The selected month's name in a chart             |

## Shapes and elevation

- Radius: 4px accents, 6px menu items, 8px controls, 10px cards and dialogs, pill badges.
- Elevation: hairline only for cards. A soft shadow for popovers and menus, a deeper one for
  dialogs. No shadow on buttons or fields.

## Components

- **Amount:** an amount is right-aligned in tables, tabular, with its sign. In is `money-in` and
  out is `money-out`; a transfer and a zero are `muted-foreground`. Currency is shown once per
  column header or card, not on every row, unless the column mixes currencies (holdings in USD
  or HKD): then each amount carries its code.
- **Transfer label:** a paired transfer's row has a small arrows icon and "Transfer · <other
  Account>" after its description, in the caption size and `muted-foreground`; its amount has no
  sign. The label moves under a description it doesn't fit beside. "Transfer" is never cut; a long
  Account name ends in "…", with the full name on hover. Settled on #15, 2026-12-27. A row whose
  match the user rejected has "Not a transfer · <other Account>" in the same way, but with no icon,
  since no money moved between the two; each Account is named once, and the amount keeps its sign.
  Settled on #18, 2026-12-29.
- **Table:** 36px rows, taller only where text wraps, hairline rules between rows, no zebra
  stripes, sticky header, amounts in the last column.
- **Text that doesn't fit:** an Account name, file name or transaction description takes up to two
  lines; anything longer ends in "…", with the full text on hover. Dates, amounts, counts and
  statuses stay on one line and are never cut. Never cut a name or description to make room for
  another column: when the columns don't fit, change the layout, not the widths. Check a table at
  1024px with enough rows to scroll, so the scrollbar is included. Ruled on #36, 2026-12-24.
- **Stat card:** a caption, one `text-figure-lg` figure, and one muted comparison line
  ("+$240 vs last month").
- **Chart:** the months of money in and out. A row of totals above it: the net as the
  `text-figure-lg` figure with a trend arrow, money in and money out as tinted badges, and the
  legend on the right. Each month's two bars stand side by side on the zero line, 6px corners,
  fading down in the money colours; the net is a line in the accent colour, with a dot per month,
  a light fill and the page's one glow (`drop-shadow-glow`). Whole dollars on the axis ("$5,000"), dashed grid lines.
  A month's whole column selects it, by click or arrow key: the selected one has an accent band
  and a `font-strong` name, a hovered one a `muted` band and its figures beside it. It is drawn
  whole at once, with no animation as it loads. Chosen by UI prototype, 2026-12-23.
- **Badge:** small and quiet: secondary by default; the import status badges use the semantic
  colours as a tint, never a solid fill.
- **Error banner:** a request that failed shows one `destructive` banner at the top of its dialog
  or screen, saying what failed and, below it, the backend's reason when it gave one (otherwise
  that the backend didn't answer), with Retry; the form stays below it, so a retry needs nothing
  re-entered. Anywhere else the failure shows (a sidebar heading), it is a mark with its own
  Retry, never a second banner. Chosen by UI prototype, 2026-12-16: at the top it stands out more.
  The mark's own Retry ruled on #13, 2026-12-23: not every screen has that data's banner.
- **Loading:** data still on its way shows a skeleton in the shape of what will come (the stat
  cards, the chart, the table's rows), in `muted`, never a blank screen or an empty table that
  looks like no data. The skeleton is one `status` named for what is loading ("Loading Money in &
  out"), so a screen reader hears it. A table that loads apart from its screen shows skeleton rows
  under its header. When the user chooses other rows for it, such as another month's, the last
  ones stay in place, the table marked `aria-busy`, until the new ones are ready; the skeleton
  rows show only once that takes 0.3 seconds. With no rows to keep, after an empty month or a
  failed one, the skeleton rows show at once. Chosen at sign-off, 2026-12-22: a skeleton keeps the
  layout from jumping when the data lands. Rows that stay ruled on #56, 2026-12-24: the table
  flickered at every click on the chart.
- **Empty:** a table with nothing to list says so in one row: an icon, a title ("No transactions
  this month") and a muted line on what would fill it. It never shows while the table is still
  loading, and adds no second primary button when the view already has one.
- **Sheet:** a table row's details open in a right-hand sheet, 448px wide (`max-w-md`), never in
  a dialog or an expanding row. On the Imports screen every row opens one, whatever its status,
  and a **Refused import**'s reason sits there, in `destructive` text; the row itself shows only
  the Refused badge and a muted info mark. Chosen by UI prototype, 2026-12-20: a sheet also has
  room for a successful run's details, and the 384px default wrapped the reason too often. The
  review of transfers is 672px (`max-w-2xl`), as it has two columns.
- **Undo:** an **Import**'s sheet shows its status badge under the file name and, while it can be
  undone, an outline Undo at its foot, never in a table column, which would take its width from the
  file names. Undo asks first, in a small dialog that says how many transactions go, with Cancel and
  a `destructive` Undo, both disabled while it runs, when the dialog can't be closed and has no X,
  so a failure always shows. An undone **Import** has an outline Undone badge and no info mark in its
  row; a flagged one's reason stays in its sheet, in `muted-foreground`. Ruled on #14, 2026-12-27.
- **Transfer's sheet:** a click anywhere on a **Transfer**'s row opens a sheet titled "Transfer"; its
  description is the row's button, underlined while the row is hovered. A row with a rejected match
  opens one titled "Not a transfer" in the same way, with a Pair beside each match; when njord then
  paired others itself, it stays open, titled "Paired", on a Note that says so. Other rows open
  nothing. It
  lists both sides, money out first, each with its description, Account, date and signed amount;
  long text wraps and is never cut. At its foot a caption says what unpairing does, above an
  outline Unpair, which asks no second question, unlike Undo, since the sheet already shows both
  sides. The sheet can't be closed while the unpair runs, and closes once it worked. A Transfer
  already unpaired elsewhere says so in the error banner, and the foot goes. Chosen by UI
  prototype, 2026-12-28: a popover showed only the other side and cramped the error, and a button
  in the row was easy to press by mistake. The sheet opens with the focus on itself, not on Unpair,
  and the second press of a double-click neither closes it nor unpairs, so nothing is unpaired
  unread. It scrolls when it is taller than the window. Dragging over a row's text selects it, to
  copy it, and opens nothing.
- **Review of transfers:** amounts that could be Transfers in more than one way are offered by a
  neutral banner above the chart, which counts the amounts and has an outline Review. It is no
  error, so it isn't tinted. Review opens a sheet with a group per amount, money out beside money
  in, each transaction once, as a bordered button. A chosen one has an accent border and tint;
  those that don't fit it are disabled. Each is a `Toggle`. Pair (outline) and Not a transfer (ghost) are enabled with
  one chosen on each side. Chosen by UI prototype, 2026-12-29: a list of each transaction with its
  candidates showed the same ones many times.
- **Note:** after each answer in the review, a `muted` box says what was done and what njord then
  paired itself, since those it paired are gone from the sheet. It stays in view while the sheet
  scrolls, as does the error banner. After the last amount the sheet closes, and the note takes the
  banner's place, with an X, until it is dismissed. A new amount to pair brings the banner back
  below it. Settled on #18, 2026-12-29.
- **Refused outcome:** a file the backend refused is an outcome, not a failed request, so it is
  no error banner: it replaces the dialog's form, as Imported does, with the reason and that
  nothing was added, and offers "Choose another file" (back to the form, Account kept, file
  cleared) beside Close. No Retry: the same file is refused again. Chosen by UI prototype,
  2026-12-20.
- **Flagged outcome:** a **Flagged import** went in, so the dialog shows what Imported does, the
  rows added and skipped, under the title "Flagged" with a warning triangle and the reason in
  `warning` text. On the Imports screen it follows the Refused row's pattern in `warning`: the
  badge and the info mark in the row, the reason in its sheet.
- **Navigation:** a left sidebar with the bounded contexts (Transactions, Budgets, Investments,
  Imports, Settings).

## Do's and Don'ts

- Do keep one primary button per view. Don't put two accent buttons side by side.
- Do colour an amount by its direction. Don't colour a whole row or cell background.
- Do align amounts on tabular figures. Don't use proportional figures in a column of numbers.
- Do put a failure in one banner at the top, with Retry. Don't leave a failed request silent, or
  report it in a toast or beside the field.
- Do use hairlines to separate. Don't add shadows to cards.
- Don't use pure black or pure white surfaces in dark mode.
