import { notFound, redirect } from "@tanstack/react-router"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AppError } from "./access"
import { isOutage, publicError } from "./errors"

// The shape libSQL gives when its server can't be reached: drizzle's wrapper,
// then fetch's TypeError, then the socket error.
function unreachableDatabase() {
  const socket = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:8080"), { code: "ECONNREFUSED" })
  const fetchFailed = new TypeError("fetch failed", { cause: socket })
  return new Error("Failed query: select * from tree where id = ?\nparams: abc", { cause: fetchFailed })
}

afterEach(() => vi.restoreAllMocks())

describe("isOutage", () => {
  it("finds a network failure anywhere in the cause chain", () => {
    expect(isOutage(unreachableDatabase())).toBe(true)
    expect(isOutage(Object.assign(new Error("x"), { code: "UND_ERR_CONNECT_TIMEOUT" }))).toBe(true)
    expect(isOutage(new Error('ConnectionFailed("Unable to open connection to local database")'))).toBe(true)
    expect(isOutage(new Error("D1_ERROR: Network connection lost."))).toBe(true)
  })

  it("leaves bugs alone", () => {
    expect(isOutage(new Error("Failed query: insert", { cause: new Error("SQLITE_CONSTRAINT: UNIQUE constraint failed") }))).toBe(false)
    expect(isOutage(new TypeError("Cannot read properties of undefined"))).toBe(false)
    expect(isOutage(undefined)).toBe(false)
  })

  it("stops on a cause that points back at itself", () => {
    const loop = new Error("loop") as Error & { cause?: unknown }
    loop.cause = loop
    expect(isOutage(loop)).toBe(false)
  })
})

describe("publicError", () => {
  it("passes through errors the client already shows", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const expected = [new AppError("not_found"), new AppError("invalid", "cycle"), new Error("signup_invite_only"), new Response("unauthorized", { status: 401 })]
    for (const error of expected) expect(publicError(error, "fn")).toBe(error)
    expect(publicError(redirect({ href: "/login" }), "fn")).toBeInstanceOf(Response)
    const missing = notFound()
    expect(publicError(missing, "fn")).toBe(missing)
    expect(log).not.toHaveBeenCalled()
  })

  it("hides a database outage behind unavailable and logs the real error", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const original = unreachableDatabase()
    const sent = publicError(original, "getTreeData")
    expect(sent).toBeInstanceOf(Error)
    expect((sent as Error).message).toBe("unavailable")
    expect(log).toHaveBeenCalledWith("[server] getTreeData failed:", original)
  })

  it("hides any other failure behind generic", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const sent = publicError(new Error("SQLITE_CONSTRAINT: secret column details"), "fn") as Error
    expect(sent.message).toBe("generic")
  })
})
