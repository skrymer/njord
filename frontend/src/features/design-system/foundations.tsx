import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  ArrowLeftRightIcon,
  CalendarIcon,
  FileUpIcon,
  WalletIcon,
} from "lucide-react"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { ColorPair } from "./color-pair"
import { Logo } from "./logo"
import { Block, BlockGrid, Example, Frame, Section } from "./showcase"

const pairs = [
  ["Canvas / ink", "background", "foreground"],
  ["Card", "card", "card-foreground"],
  ["Popover", "popover", "popover-foreground"],
  ["Accent", "primary", "primary-foreground"],
  ["Secondary", "secondary", "secondary-foreground"],
  ["Muted", "muted", "muted-foreground"],
  ["Hover wash", "accent", "accent-foreground"],
  ["Error on canvas", "background", "destructive"],
  ["Money in on canvas", "background", "money-in"],
  ["Money out on canvas", "background", "money-out"],
  ["Flagged on canvas", "background", "warning"],
  ["Success on canvas", "background", "success"],
  ["Money in on card", "card", "money-in"],
] as const

const swatches = [
  ["Surfaces", ["background", "card", "popover", "muted"]],
  ["Lines and focus", ["border", "input", "ring"]],
  ["Text", ["foreground", "muted-foreground"]],
  ["Action", ["primary", "secondary", "accent"]],
  ["Status", ["money-in", "money-out", "warning", "success", "destructive"]],
  ["Charts", ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"]],
  [
    "Sidebar",
    [
      "sidebar",
      "sidebar-foreground",
      "sidebar-primary",
      "sidebar-primary-foreground",
      "sidebar-accent",
      "sidebar-accent-foreground",
      "sidebar-border",
      "sidebar-ring",
    ],
  ],
] as const

const typeScale = [
  ["text-page-title", "20 / 28 / 600", "The page heading", "December overview"],
  [
    "text-section-title",
    "15 / 22 / 600",
    "Card and section headings",
    "Spending by category",
  ],
  [
    "text-body",
    "14 / 20 / 400",
    "Body text, table cells",
    "Woolworths 1234 Newtown, groceries for the week",
  ],
  ["text-label", "13 / 18 / 500", "Field labels, column headers", "Account"],
  [
    "text-caption",
    "12 / 16 / 400",
    "Hints, timestamps, footnotes",
    "Imported 12 Dec at 09:41 from CommBank CSV",
  ],
  [
    "text-figure-lg",
    "28 / 32 / 600 / tabular",
    "A card's headline figure",
    "$2,570.18",
  ],
  ["text-figure", "14 / 20 / 500 / tabular", "An amount in a table", "−187.45"],
] as const

const radii = [
  ["sm", "4px", "accents", "rounded-sm"],
  ["md", "6px", "menu and select items", "rounded-md"],
  ["lg", "8px", "buttons, inputs, tabs, popovers", "rounded-lg"],
  ["xl", "10px", "cards, dialogs", "rounded-xl"],
  ["2xl", "12px", "toasts", "rounded-2xl"],
  ["full", "pill", "badges", "rounded-full"],
] as const

const elevations = [
  ["Flat", "Canvas and bands", ""],
  ["Hairline", "Cards, tables", "ring-1 ring-foreground/10"],
  ["Soft", "Popovers, menus, selects", "shadow-md ring-1 ring-foreground/10"],
  ["Deep", "Dialogs, sheets", "shadow-lg ring-1 ring-foreground/10"],
] as const

const icons = [
  WalletIcon,
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  ArrowLeftRightIcon,
  FileUpIcon,
  CalendarIcon,
]

function ColorRoles() {
  return (
    <Block
      title="Colour roles"
      use="Each surface with its text colour, and the contrast measured live. Body text needs 4.5:1."
      wide
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {pairs.map(([name, background, foreground]) => (
          <ColorPair
            key={name}
            name={name}
            background={background}
            foreground={foreground}
          />
        ))}
      </div>
    </Block>
  )
}

function Palette() {
  return (
    <Block title="Palette" use="Every token, grouped by role." wide>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {swatches.map(([group, tokens]) => (
          <div key={group} className="flex flex-col gap-2">
            <span className="text-label">{group}</span>
            <div className="flex flex-col gap-1.5">
              {tokens.map((token) => (
                <div key={token} className="flex items-center gap-3">
                  <span
                    className="size-6 shrink-0 rounded-md ring-1 ring-foreground/10"
                    style={{ backgroundColor: `var(--${token})` }}
                  />
                  <span className="font-mono text-caption text-muted-foreground">
                    --{token}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Block>
  )
}

function Typography() {
  return (
    <Block
      title="Typography"
      use="Geist for everything, Geist Mono for codes. Figures are tabular wherever one can sit above another."
      wide
    >
      <Frame>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="px-4">Token</TableHead>
              <TableHead className="px-4">Spec</TableHead>
              <TableHead className="px-4">Use</TableHead>
              <TableHead className="px-4">Specimen</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {typeScale.map(([token, spec, use, specimen]) => (
              <TableRow key={token}>
                <TableCell className="px-4 font-mono text-caption">
                  {token}
                </TableCell>
                <TableCell className="px-4 text-caption text-muted-foreground">
                  {spec}
                </TableCell>
                <TableCell className="px-4 text-caption text-muted-foreground">
                  {use}
                </TableCell>
                <TableCell className="max-w-80 truncate px-4">
                  <span className={token}>{specimen}</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Frame>
      <p className="max-w-2xl text-body">
        Imported transactions are matched against the rules in{" "}
        <a
          href="#example"
          className="text-primary underline underline-offset-4"
        >
          Settings
        </a>
        , and anything unmatched lands in{" "}
        <code className="font-mono">Uncategorised</code>. A transfer between
        your own accounts counts as neither money in nor money out, so it never
        inflates a month&apos;s spending.
      </p>
    </Block>
  )
}

function Radius() {
  return (
    <Block title="Radius" use="The same box at every step, and what takes it.">
      <Example className="items-end">
        {radii.map(([step, value, use, className]) => (
          <div key={step} className="flex w-24 flex-col gap-2">
            <div
              className={`h-12 border-2 border-primary/60 bg-primary/10 ${className}`}
            />
            <span className="text-label">
              {step} · {value}
            </span>
            <span className="text-caption text-muted-foreground">{use}</span>
          </div>
        ))}
      </Example>
    </Block>
  )
}

function Elevation() {
  return (
    <Block
      title="Elevation"
      use="Hairlines carry structure. Shadows only lift what floats."
    >
      <div className="grid grid-cols-2 gap-4 rounded-xl bg-muted p-4">
        {elevations.map(([name, use, className]) => (
          <div
            key={name}
            className={`flex flex-col gap-0.5 rounded-xl bg-card p-4 ${className}`}
          >
            <span className="text-label">{name}</span>
            <span className="text-caption text-muted-foreground">{use}</span>
          </div>
        ))}
      </div>
    </Block>
  )
}

function Icons() {
  return (
    <Block
      title="Icons"
      use="Lucide, at the sizes components use, in ink and muted."
    >
      <Example>
        {["size-3.5", "size-4", "size-5"].map((size) =>
          icons.map((Icon, index) => (
            <Icon
              key={`${size}-${index}`}
              className={`${size} ${index % 2 ? "text-muted-foreground" : ""}`}
            />
          ))
        )}
      </Example>
    </Block>
  )
}

export function Foundations() {
  return (
    <Section
      id="foundations"
      title="Foundations"
      lead="Neutral surfaces on a cool grey, one teal-blue accent, and colour reserved for the direction money moves."
    >
      <BlockGrid>
        <Logo />
        <ColorRoles />
        <Palette />
        <Typography />
        <Radius />
        <Elevation />
        <Icons />
      </BlockGrid>
    </Section>
  )
}
