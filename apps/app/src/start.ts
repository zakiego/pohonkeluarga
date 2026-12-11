import { createMiddleware, createStart } from "@tanstack/react-start"
import { publicError } from "@/server/errors"

// Every server function runs inside this, in the browser's calls and during
// server rendering alike, so each unexpected failure is logged once and the
// visitor gets a message instead of a stack trace.
const reportErrors = createMiddleware({ type: "function" }).server(async ({ next, serverFnMeta }) => {
  try {
    return await next()
  } catch (error) {
    throw publicError(error, `${serverFnMeta.name} (${serverFnMeta.filename})`)
  }
})

export const startInstance = createStart(() => ({
  functionMiddleware: [reportErrors],
}))
