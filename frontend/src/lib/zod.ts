import { z } from "zod"

// Zod otherwise tries to generate code as a schema is built, which the desktop app's Content
// Security Policy blocks. Import z from here, so this is set before any schema is.
z.config({ jitless: true })

export { z }
