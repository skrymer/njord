import { useQuery } from "@tanstack/react-query"
import {
  CircleAlertIcon,
  FileUpIcon,
  RotateCwIcon,
  WalletIcon,
} from "lucide-react"
import { NavLink, Outlet } from "react-router"

import { listAccountsOptions } from "@/api/generated/@tanstack/react-query.gen"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@/components/ui/sidebar"
import { Wordmark } from "@/components/wordmark"

function Accounts() {
  const {
    data: accounts = [],
    isError,
    refetch,
  } = useQuery(listAccountsOptions())
  return (
    <SidebarGroup>
      <SidebarGroupLabel className="gap-2">
        Accounts
        {/* A mark and its own Retry, never a second banner: not every screen has the Accounts'. */}
        {isError && (
          <CircleAlertIcon
            role="img"
            aria-hidden={false}
            aria-label="The Accounts couldn't load"
            className="text-destructive"
          />
        )}
      </SidebarGroupLabel>
      {isError && (
        <SidebarGroupAction
          aria-label="Retry the Accounts"
          title="Retry the Accounts"
          onClick={() => void refetch()}
        >
          <RotateCwIcon />
        </SidebarGroupAction>
      )}
      <SidebarGroupContent>
        <SidebarMenu>
          {accounts.map((account) => (
            <SidebarMenuItem key={account.id}>
              <SidebarMenuButton>
                <WalletIcon />
                <span>{account.name}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

/** The workspace: the sidebar, with the screens and the user's Accounts, beside the current screen. */
export function WorkspaceLayout() {
  return (
    <SidebarProvider>
      <Sidebar collapsible="none" className="sticky top-0 h-svh border-r">
        <SidebarHeader className="px-4">
          <Wordmark />
        </SidebarHeader>
        <SidebarContent>
          <nav aria-label="Workspace">
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    {/* `end`, or / would be current on every screen. */}
                    <NavLink to="/" end>
                      {({ isActive }) => (
                        <SidebarMenuButton asChild isActive={isActive}>
                          <span>
                            <WalletIcon />
                            <span>Money in & out</span>
                          </span>
                        </SidebarMenuButton>
                      )}
                    </NavLink>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <NavLink to="/imports">
                      {({ isActive }) => (
                        <SidebarMenuButton asChild isActive={isActive}>
                          <span>
                            <FileUpIcon />
                            <span>Imports</span>
                          </span>
                        </SidebarMenuButton>
                      )}
                    </NavLink>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            <Accounts />
          </nav>
        </SidebarContent>
      </Sidebar>
      <SidebarInset>
        <Outlet />
      </SidebarInset>
    </SidebarProvider>
  )
}
