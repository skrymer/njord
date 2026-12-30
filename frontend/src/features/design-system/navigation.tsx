import {
  ArrowLeftRightIcon,
  FileUpIcon,
  LineChartIcon,
  PiggyBankIcon,
  SettingsIcon,
  WalletIcon,
} from "lucide-react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@/components/ui/sidebar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Wordmark } from "@/components/wordmark"

import { Block, BlockGrid, Example, Frame, Section } from "./showcase"

const contexts = [
  { title: "Overview", icon: WalletIcon },
  { title: "Transactions", icon: ArrowLeftRightIcon },
  { title: "Budgets", icon: PiggyBankIcon },
  { title: "Investments", icon: LineChartIcon },
  { title: "Imports", icon: FileUpIcon, badge: "3" },
]

/** The app's shell rail, inline: collapsible="none" keeps it inside its frame. */
export function AppSidebar({ active }: { active: string }) {
  return (
    // h-auto: the frame sets no height for h-full to resolve, so the row stretches the rail instead.
    <Sidebar collapsible="none" className="h-auto border-r">
      <SidebarHeader className="px-4">
        <Wordmark />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Money</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {contexts.map((context) => (
                <SidebarMenuItem key={context.title}>
                  <SidebarMenuButton isActive={context.title === active}>
                    <context.icon />
                    <span>{context.title}</span>
                  </SidebarMenuButton>
                  {context.badge && (
                    <SidebarMenuBadge>{context.badge}</SidebarMenuBadge>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton>
              <SettingsIcon />
              <span>Settings</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}

function Shell() {
  return (
    <Block
      title="Sidebar"
      use="The app's left rail: one entry per area of njord, the current one highlighted."
    >
      <Frame>
        <SidebarProvider className="min-h-0">
          <AppSidebar active="Transactions" />
          <SidebarInset className="p-4">
            <span className="text-caption text-muted-foreground">
              The page sits here.
            </span>
          </SidebarInset>
        </SidebarProvider>
      </Frame>
    </Block>
  )
}

const tabs = [
  ["transactions", "142 transactions this month."],
  ["rules", "12 categorisation rules."],
  ["settings", "The account's name and number."],
] as const

function TabsBlock() {
  return (
    <Block
      title="Tabs"
      use="Views of one thing: an account's transactions, rules and settings."
    >
      <Example className="block">
        <Tabs defaultValue="transactions">
          <TabsList>
            <TabsTrigger value="transactions">Transactions</TabsTrigger>
            <TabsTrigger value="rules">Rules</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
            <TabsTrigger value="closed" disabled>
              Closed
            </TabsTrigger>
          </TabsList>
          {tabs.map(([value, text]) => (
            <TabsContent
              key={value}
              value={value}
              className="pt-3 text-body text-muted-foreground"
            >
              {text}
            </TabsContent>
          ))}
        </Tabs>
        <Tabs defaultValue="month" className="mt-4">
          <TabsList variant="line">
            <TabsTrigger value="month">Month</TabsTrigger>
            <TabsTrigger value="quarter">Quarter</TabsTrigger>
            <TabsTrigger value="year">Year</TabsTrigger>
          </TabsList>
        </Tabs>
      </Example>
    </Block>
  )
}

function Wayfinding() {
  return (
    <Block
      title="Breadcrumb and pagination"
      use="Where a detail page sits, and paging a long list."
    >
      <Example className="flex-col items-start gap-4">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#navigation">Imports</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#navigation">
                CommBank Everyday
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="max-w-48">
              <BreadcrumbPage className="truncate">
                CSVData_Everyday_2026-12-12_full_statement.csv
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <Pagination className="mx-0 w-auto">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious href="#navigation" />
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#navigation">1</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#navigation" isActive>
                2
              </PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#navigation">3</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationEllipsis />
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#navigation">12</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext href="#navigation" />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </Example>
    </Block>
  )
}

export function Navigation() {
  return (
    <Section
      id="navigation"
      title="Navigation"
      lead="A left rail for the areas of njord, tabs for views of one thing."
    >
      <BlockGrid>
        <Shell />
        <TabsBlock />
        <Wayfinding />
      </BlockGrid>
    </Section>
  )
}
