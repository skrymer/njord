import type { MenuItemConstructorOptions } from "electron"
import { BACK_UP_ITEM, RESTORE_ITEM } from "./backup.ts"

/** The ids of the Settings ▸ API key… and Design page items, by which the e2e tests click them. */
export const API_KEY_ITEM = "api-key"
export const DESIGN_PAGE_ITEM = "design-page"

/**
 * The app's menu: File ▸ Back up… and Restore…, which run [backUp] and [restore], then
 * Electron's own Quit, or Close on macOS, where Quit is the app menu's; Electron's own Edit, View and Window
 * menus, the app menu first on macOS (https://www.electronjs.org/docs/latest/api/menu#examples);
 * and Settings ▸ API key… and Design page, which run [openApiKey] and [openDesignPage].
 */
export function menuTemplate({
  openApiKey,
  openDesignPage,
  backUp,
  restore,
  mac,
}: {
  openApiKey: () => void
  openDesignPage: () => void
  backUp: () => void
  restore: () => void
  mac: boolean
}): MenuItemConstructorOptions[] {
  return [
    ...(mac ? [{ role: "appMenu" } as const] : []),
    {
      label: "File",
      submenu: [
        { id: BACK_UP_ITEM, label: "Back up…", click: () => backUp() },
        { id: RESTORE_ITEM, label: "Restore…", click: () => restore() },
        { type: "separator" },
        mac ? { role: "close" } : { role: "quit" },
      ],
    },
    { role: "editMenu" },
    {
      label: "Settings",
      submenu: [
        { id: API_KEY_ITEM, label: "API key…", click: () => openApiKey() },
        {
          id: DESIGN_PAGE_ITEM,
          label: "Design page",
          click: () => openDesignPage(),
        },
      ],
    },
    { role: "viewMenu" },
    { role: "windowMenu" },
  ]
}
