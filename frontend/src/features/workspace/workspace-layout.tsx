import { useQuery } from "@tanstack/react-query"
import { CircleAlertIcon, FileUpIcon, WalletIcon } from "lucide-react"
import { NavLink, Outlet } from "react-router"

import { listAccountsOptions } from "@/api/generated/@tanstack/react-query.gen"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@/components/ui/sidebar"

function Accounts() {
  const { data: accounts = [], isError } = useQuery(listAccountsOptions())
  return (
    <SidebarGroup>
      <SidebarGroupLabel className="gap-2">
        Accounts
        {/* Only a mark: the screen's banner says what failed and offers the retry. */}
        {isError && (
          <CircleAlertIcon
            role="img"
            aria-hidden={false}
            aria-label="The Accounts couldn't load"
            className="text-destructive"
          />
        )}
      </SidebarGroupLabel>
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
      <Sidebar collapsible="none" className="h-svh border-r">
        <SidebarHeader>
          <span className="px-2 text-section-title">njord</span>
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
