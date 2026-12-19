import * as React from "react"
import { SearchIcon } from "lucide-react"

import { Calendar } from "@/components/ui/calendar"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

import { accounts } from "./sample-data"
import { Block, BlockGrid, Example, Section } from "./showcase"
import { StateMatrix, previewState } from "./state-matrix"

const fieldStates = ["default", "hover", "focus", "disabled", "invalid"]

function FieldMatrix() {
  return (
    <Block
      title="Input, select and textarea"
      use="Every field shares one height, outline and focus ring."
      wide
    >
      <StateMatrix
        rows={["input", "input group", "select", "textarea"] as const}
        states={fieldStates}
        render={(row, state) => {
          if (row === "input group") {
            return (
              <InputGroup className="w-36">
                <InputGroupAddon>
                  <InputGroupText>$</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput placeholder="0.00" {...previewState(state)} />
              </InputGroup>
            )
          }
          if (row === "select") {
            return (
              <Select>
                <SelectTrigger className="w-36" {...previewState(state)}>
                  <SelectValue placeholder="Account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account} value={account}>
                      {account}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )
          }
          if (row === "textarea") {
            return (
              <Textarea
                className="min-h-8 w-36"
                rows={1}
                placeholder="Note"
                {...previewState(state)}
              />
            )
          }
          return (
            <Input
              className="w-36"
              placeholder="Woolworths"
              {...previewState(state)}
            />
          )
        }}
      />
    </Block>
  )
}

function RuleForm() {
  return (
    <Block
      title="Field"
      use="Label above, hint below, the error replacing the hint. Forms are a FieldGroup of Fields."
    >
      <Example className="block">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="rule-match">Description contains</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput id="rule-match" defaultValue="WOOLWORTHS" />
            </InputGroup>
            <FieldDescription>
              Matched against the bank&apos;s description, ignoring case.
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="rule-category">Category</FieldLabel>
            <Select defaultValue="groceries">
              <SelectTrigger id="rule-category" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="groceries">Groceries</SelectItem>
                <SelectItem value="transport">Transport</SelectItem>
                <SelectItem value="utilities">Utilities</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field data-invalid>
            <FieldLabel htmlFor="rule-limit">Monthly budget</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <InputGroupText>$</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                id="rule-limit"
                defaultValue="-40"
                aria-invalid
              />
            </InputGroup>
            <FieldError>A budget can&apos;t be negative.</FieldError>
          </Field>
          <Field data-disabled>
            <FieldLabel htmlFor="rule-account">Account</FieldLabel>
            <Input id="rule-account" defaultValue="Everyday" disabled />
            <FieldDescription>
              Rules apply to every account for now.
            </FieldDescription>
          </Field>
        </FieldGroup>
      </Example>
    </Block>
  )
}

function Choices() {
  return (
    <Block
      title="Checkbox and switch"
      use="A checkbox picks; a switch turns a setting on now."
    >
      <Example className="block">
        <FieldGroup>
          <FieldSet>
            <FieldLegend variant="label">Count as spending</FieldLegend>
            <Field orientation="horizontal">
              <Checkbox id="spend-card" defaultChecked />
              <FieldLabel htmlFor="spend-card">
                Credit card purchases
              </FieldLabel>
            </Field>
            <Field orientation="horizontal">
              <Checkbox id="spend-fees" />
              <FieldLabel htmlFor="spend-fees">Bank fees</FieldLabel>
            </Field>
            <Field orientation="horizontal" data-disabled>
              <Checkbox id="spend-transfers" disabled />
              <FieldLabel htmlFor="spend-transfers">
                Transfers between my accounts
              </FieldLabel>
            </Field>
          </FieldSet>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="hide-cents">
                Round to whole dollars
              </FieldLabel>
              <FieldDescription>
                In charts and cards; tables keep the cents.
              </FieldDescription>
            </FieldContent>
            <Switch id="hide-cents" />
          </Field>
        </FieldGroup>
      </Example>
    </Block>
  )
}

function ChoiceMatrix() {
  return (
    <Block
      title="Checkbox and switch states"
      use="Off and on, each in every state a field takes."
      wide
    >
      <StateMatrix
        rows={
          ["checkbox off", "checkbox on", "switch off", "switch on"] as const
        }
        states={fieldStates}
        render={(row, state) => {
          const on = row.endsWith(" on")
          const label = `${row}, ${state}`
          return row.startsWith("checkbox") ? (
            <Checkbox
              aria-label={label}
              defaultChecked={on}
              {...previewState(state)}
            />
          ) : (
            <Switch
              aria-label={label}
              defaultChecked={on}
              {...previewState(state)}
            />
          )
        }}
      />
    </Block>
  )
}

function DatePicker() {
  const [date, setDate] = React.useState<Date | undefined>(
    new Date(2026, 11, 12)
  )
  return (
    <Block
      title="Calendar and label"
      use="Picking a day for a statement period."
    >
      <Example className="flex-col items-start">
        <Label>Statement date</Label>
        <Calendar
          mode="single"
          selected={date}
          onSelect={setDate}
          defaultMonth={new Date(2026, 11, 1)}
          className="rounded-lg ring-1 ring-foreground/10"
        />
      </Example>
    </Block>
  )
}

export function Inputs() {
  return (
    <Section
      id="inputs"
      title="Inputs"
      lead="Fields line up with buttons at 32px, take a hairline outline, and show focus in the accent."
    >
      <BlockGrid>
        <FieldMatrix />
        <RuleForm />
        <Choices />
        <ChoiceMatrix />
        <DatePicker />
      </BlockGrid>
    </Section>
  )
}
