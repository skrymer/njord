import { FileUpIcon, SearchIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { InOutChart, StatCard, TransactionsTable } from "./data-display"
import { AppSidebar } from "./navigation"
import { transactions } from "./sample-data"
import { Section } from "./showcase"

function MonthScreen() {
  return (
    <SidebarProvider className="min-h-0">
      <AppSidebar active="Overview" />
      <SidebarInset className="flex flex-col gap-6 p-6">
        <header className="flex items-center justify-between gap-4">
          <div className="flex flex-col">
            <h3 className="type-page-title">December 2026</h3>
            <span className="type-caption text-muted-foreground">
              All accounts · last import 12 Dec
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ToggleGroup type="single" defaultValue="month" variant="outline">
              <ToggleGroupItem value="month">Month</ToggleGroupItem>
              <ToggleGroupItem value="year">Year</ToggleGroupItem>
            </ToggleGroup>
            <Button>
              <FileUpIcon data-icon="inline-start" />
              Import CSV
            </Button>
          </div>
        </header>
        <div className="grid gap-4 lg:grid-cols-3">
          <StatCard
            title="Money in"
            cents={646_430}
            direction="in"
            comparison="+$240.00 vs November"
          />
          <StatCard
            title="Money out"
            cents={389_015}
            direction="out"
            comparison="−$1,350.20 vs November"
          />
          <StatCard
            title="Net"
            cents={257_415}
            direction="in"
            comparison="Your best month since July"
          />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Money in and out</CardTitle>
            <CardDescription>The last six months</CardDescription>
          </CardHeader>
          <CardContent>
            <InOutChart />
          </CardContent>
        </Card>
        <Card className="gap-0 pb-0">
          <CardHeader className="flex items-center justify-between gap-4 pb-3">
            <CardTitle>Recent transactions</CardTitle>
            <InputGroup className="w-56">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Search descriptions"
                aria-label="Search descriptions"
              />
            </InputGroup>
          </CardHeader>
          <TransactionsTable rows={transactions} />
        </Card>
      </SidebarInset>
    </SidebarProvider>
  )
}

export function ExampleScreen() {
  return (
    <Section
      id="example"
      title="Example screen"
      lead="The month overview, built only from the tokens and components above."
    >
      <div className="overflow-hidden rounded-xl ring-1 ring-foreground/10">
        <MonthScreen />
      </div>
      <div className="dark overflow-hidden rounded-xl ring-1 ring-foreground/10">
        <MonthScreen />
      </div>
    </Section>
  )
}
