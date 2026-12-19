import * as React from "react"

type Theme = "dark" | "light" | "system"
type ResolvedTheme = "dark" | "light"

type ThemeProviderProps = {
  children: React.ReactNode
}

type ThemeProviderState = {
  theme: Theme
}

const STORAGE_KEY = "theme"
const DEFAULT_THEME: Theme = "system"
const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)"
const THEME_VALUES: Theme[] = ["dark", "light", "system"]

const ThemeProviderContext = React.createContext<ThemeProviderState>({
  theme: DEFAULT_THEME,
})

function isTheme(value: string | null): value is Theme {
  return THEME_VALUES.includes(value as Theme)
}

function getSystemTheme(): ResolvedTheme {
  if (window.matchMedia(COLOR_SCHEME_QUERY).matches) {
    return "dark"
  }

  return "light"
}

/** Switches still holding the page's transitions: only the last one to finish releases them. */
let switchesHolding = 0

function disableTransitionsTemporarily() {
  switchesHolding += 1
  document.documentElement.classList.add("theme-switching")

  return () => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        switchesHolding -= 1
        if (switchesHolding === 0)
          document.documentElement.classList.remove("theme-switching")
      })
    })
  }
}

/** A field, an open menu or list (where a letter jumps to an item), or a dialog: d is theirs, not the shortcut's. */
function takesTypedKeys(target: EventTarget | null) {
  // A keystroke targets an element; a script can still send one to the document or the window.
  if (!(target instanceof Element)) {
    return false
  }

  if (target instanceof HTMLElement && target.isContentEditable) {
    return true
  }

  const owner = target.closest(
    "input, textarea, select, [contenteditable='true'], [role='menu'], [role='listbox'], [role='dialog']"
  )
  if (owner) {
    return true
  }

  return false
}

function applyTheme(nextTheme: Theme) {
  const root = document.documentElement
  const resolvedTheme = nextTheme === "system" ? getSystemTheme() : nextTheme
  const restoreTransitions = disableTransitionsTemporarily()

  root.classList.remove("light", "dark")
  root.classList.add(resolvedTheme)

  restoreTransitions()
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [theme, setThemeState] = React.useState<Theme>(() => {
    const storedTheme = localStorage.getItem(STORAGE_KEY)
    if (isTheme(storedTheme)) {
      return storedTheme
    }

    return DEFAULT_THEME
  })

  React.useEffect(() => {
    applyTheme(theme)

    if (theme !== "system") {
      return undefined
    }

    const mediaQuery = window.matchMedia(COLOR_SCHEME_QUERY)
    const handleChange = () => {
      applyTheme("system")
    }

    mediaQuery.addEventListener("change", handleChange)

    return () => {
      mediaQuery.removeEventListener("change", handleChange)
    }
  }, [theme])

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) {
        return
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }

      if (takesTypedKeys(event.target)) {
        return
      }

      if (event.key.toLowerCase() !== "d") {
        return
      }

      setThemeState((currentTheme) => {
        const nextTheme =
          currentTheme === "dark"
            ? "light"
            : currentTheme === "light"
              ? "dark"
              : getSystemTheme() === "dark"
                ? "light"
                : "dark"

        localStorage.setItem(STORAGE_KEY, nextTheme)
        return nextTheme
      })
    }

    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [])

  React.useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) {
        return
      }

      if (event.key !== STORAGE_KEY) {
        return
      }

      if (isTheme(event.newValue)) {
        setThemeState(event.newValue)
        return
      }

      setThemeState(DEFAULT_THEME)
    }

    window.addEventListener("storage", handleStorageChange)

    return () => {
      window.removeEventListener("storage", handleStorageChange)
    }
  }, [])

  const value = React.useMemo(() => ({ theme }), [theme])

  return (
    <ThemeProviderContext.Provider value={value}>
      {children}
    </ThemeProviderContext.Provider>
  )
}

export const useTheme = () => React.useContext(ThemeProviderContext)
