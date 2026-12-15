import type { CreateClientConfig } from "./generated/client.gen"

/**
 * The generated client's base URL: the page's own origin, which serves /api (Vite's proxy in
 * development, the desktop shell's app:// handler when packaged). A Request needs an absolute URL
 * outside a browser, as in the tests.
 */
export const createClientConfig: CreateClientConfig = (config) => ({
  ...config,
  baseUrl: window.location.origin,
})
