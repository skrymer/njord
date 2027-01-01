import { z } from "zod"

// Zod otherwise tries to generate code as a schema is built, which the desktop app's Content
// Security Policy blocks. Set on import, since modules build their schemas as they load.
z.config({ jitless: true })
