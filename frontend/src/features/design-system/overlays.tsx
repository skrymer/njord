import { CalendarIcon, EllipsisIcon, InfoIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import { Amount } from "@/components/amount"
import { Block, BlockGrid, Example, Section } from "./showcase"

function DialogExample() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Rename account (dialog)</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename account</DialogTitle>
          <DialogDescription>
            The name njord shows; the bank&apos;s stays as imported.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="account-name">Name</FieldLabel>
            <Input id="account-name" defaultValue="Everyday" />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SheetExample() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Transaction details (sheet)</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Woolworths 1234 Newtown</SheetTitle>
          <SheetDescription>11 Dec 2026 · Everyday</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-1 px-4">
          <span className="text-caption text-muted-foreground">
            Amount (AUD)
          </span>
          <Amount cents={18_745} direction="out" large />
        </div>
        <SheetFooter>
          <Button>Change category</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function PopoverExample() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">
          <CalendarIcon data-icon="inline-start" />
          Pick a date (popover)
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0">
        <Calendar mode="single" defaultMonth={new Date(2026, 11, 1)} />
      </PopoverContent>
    </Popover>
  )
}

function MenuExample() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Row actions (menu)">
          <EllipsisIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52" align="start">
        <DropdownMenuLabel>Transaction</DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuItem>
            Change category
            <DropdownMenuShortcut>C</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem>Mark as transfer</DropdownMenuItem>
          <DropdownMenuItem>Split</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function TooltipExample() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="What counts as spending (tooltip)"
        >
          <InfoIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        Transfers between your accounts aren&apos;t spending.
      </TooltipContent>
    </Tooltip>
  )
}

export function Overlays() {
  return (
    <Section
      id="overlays"
      title="Overlays"
      lead="Floating layers lift with a shadow; everything else stays flat. Each trigger opens the real thing."
    >
      <BlockGrid>
        <Block
          title="Dialog and sheet"
          use="A dialog for a short decision; a sheet for a transaction's details beside the list."
        >
          <Example>
            <DialogExample />
            <SheetExample />
          </Example>
        </Block>
        <Block
          title="Popover, menu and tooltip"
          use="A picker, a row's actions, and a hint on hover."
        >
          <Example>
            <PopoverExample />
            <MenuExample />
            <TooltipExample />
          </Example>
        </Block>
      </BlockGrid>
    </Section>
  )
}
