import {
  ChevronDownIcon,
  DownloadIcon,
  FileUpIcon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Spinner } from "@/components/ui/spinner"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { Block, BlockGrid, Example, Section } from "./showcase"
import { StateMatrix, previewState } from "./state-matrix"

const buttonVariants = [
  "default",
  "outline",
  "secondary",
  "ghost",
  "destructive",
  "link",
] as const

const badgeVariants = [
  "secondary",
  "outline",
  "default",
  "in",
  "out",
  "warning",
  "destructive",
] as const

function Buttons() {
  return (
    <Block
      title="Button"
      use="One accent button per view, for the action the view exists for. Outline and ghost for the rest."
      wide
    >
      <Example caption="Typical: the import screen's actions.">
        <Button>
          <FileUpIcon data-icon="inline-start" />
          Import CSV
        </Button>
        <Button variant="outline">Cancel</Button>
      </Example>
      <StateMatrix
        rows={buttonVariants}
        states={["default", "hover", "focus", "active", "disabled", "loading"]}
        render={(variant, state) =>
          state === "loading" ? (
            <Button variant={variant} disabled>
              <Spinner data-icon="inline-start" />
              Importing
            </Button>
          ) : (
            <Button variant={variant} {...previewState(state)}>
              Import CSV
            </Button>
          )
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Example caption="Sizes: xs, sm, default, lg.">
          <Button size="xs" variant="outline">
            Filter
          </Button>
          <Button size="sm" variant="outline">
            Filter
          </Button>
          <Button variant="outline">Filter</Button>
          <Button size="lg" variant="outline">
            Filter
          </Button>
        </Example>
        <Example caption="Leading, trailing and icon-only.">
          <Button variant="outline">
            <PlusIcon data-icon="inline-start" />
            Add rule
          </Button>
          <Button variant="outline">
            Export
            <ChevronDownIcon data-icon="inline-end" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Refresh">
            <RefreshCwIcon />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Delete">
            <Trash2Icon />
          </Button>
        </Example>
        <Example caption="A long label keeps one line and stays readable.">
          <Button variant="outline" className="max-w-full">
            <DownloadIcon data-icon="inline-start" />
            <span className="truncate">Download every transaction as CSV</span>
          </Button>
        </Example>
      </div>
    </Block>
  )
}

function Toggles() {
  return (
    <Block
      title="Toggle and toggle group"
      use="Switching a view's lens: the period, or which direction of money to show."
    >
      <Example caption="Period and direction filters.">
        <ToggleGroup type="single" defaultValue="month" variant="outline">
          <ToggleGroupItem value="month">Month</ToggleGroupItem>
          <ToggleGroupItem value="quarter">Quarter</ToggleGroupItem>
          <ToggleGroupItem value="year">Year</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="multiple" defaultValue={["in", "out"]}>
          <ToggleGroupItem value="in">In</ToggleGroupItem>
          <ToggleGroupItem value="out">Out</ToggleGroupItem>
          <ToggleGroupItem value="transfer">Transfers</ToggleGroupItem>
        </ToggleGroup>
      </Example>
      <StateMatrix
        rows={["default", "outline"] as const}
        states={["off", "on", "hover", "focus", "disabled"]}
        render={(variant, state) => (
          <Toggle
            variant={variant}
            defaultPressed={state === "on"}
            {...previewState(state)}
          >
            Hide transfers
          </Toggle>
        )}
      />
    </Block>
  )
}

function Badges() {
  return (
    <Block
      title="Badge"
      use="Quiet labels. Status takes a tint of its colour, never a solid fill."
    >
      <Example caption="Every variant.">
        {badgeVariants.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
      </Example>
      <Example caption="In context: an import's status, a category, a long merchant.">
        <Badge variant="success">Imported</Badge>
        <Badge variant="warning">3 flagged</Badge>
        <Badge variant="destructive">Failed</Badge>
        <Badge variant="secondary">Groceries</Badge>
        <Badge variant="outline" className="max-w-48">
          <span className="truncate">Sydney Water Corporation Quarterly</span>
        </Badge>
      </Example>
    </Block>
  )
}

function Kbds() {
  return (
    <Block title="Kbd" use="A keyboard shortcut, named where the action is.">
      <Example>
        <span className="text-body text-muted-foreground">
          Toggle dark mode <Kbd>D</Kbd>
        </span>
        <span className="text-body text-muted-foreground">
          Search{" "}
          <KbdGroup>
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </span>
      </Example>
    </Block>
  )
}

export function Actions() {
  return (
    <Section
      id="actions"
      title="Actions"
      lead="Compact 32px controls, an accent for the one action a view exists for, and nothing louder."
    >
      <BlockGrid>
        <Buttons />
        <Toggles />
        <Badges />
        <Kbds />
      </BlockGrid>
    </Section>
  )
}
