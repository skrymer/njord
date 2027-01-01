import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"

import "./index.css"
// Before App, whose modules build their Zod schemas as they load.
import "./zod-config.ts"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { applyStyleNonce } from "./style-nonce.ts"

// njord's backend runs on the user's computer, so requests go out while that is offline too; by
// default they would wait for a network.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { networkMode: "always" },
    mutations: { networkMode: "always" },
  },
})

// Before anything renders: Radix and the like read the nonce as they inject their styles.
applyStyleNonce()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>
)
