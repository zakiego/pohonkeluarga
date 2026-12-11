import { describe, expect, it } from "vitest"
import { errorKey, isUnavailable } from "./error-message"

describe("errorKey", () => {
  it("maps an AppError code to its message", () => {
    expect(errorKey(new Error("not_found"))).toBe("errors.not_found")
    expect(errorKey({ message: "cycle" })).toBe("errors.cycle")
  })

  it("reads a server that sent unavailable", () => {
    expect(errorKey(new Error("unavailable"))).toBe("errors.unavailable")
  })

  it("reads a request that never got an answer as unavailable", () => {
    expect(errorKey(new TypeError("Failed to fetch"))).toBe("errors.unavailable")
    expect(errorKey(new TypeError("NetworkError when attempting to fetch resource."))).toBe("errors.unavailable")
    expect(errorKey(new TypeError("Load failed"))).toBe("errors.unavailable")
  })

  it("reads a proxy's error page as unavailable", () => {
    expect(errorKey(new Error("<!DOCTYPE html><html><title>502 Bad Gateway</title></html>"))).toBe("errors.unavailable")
    expect(errorKey(new Error("error code: 502"))).toBe("errors.unavailable")
  })

  it("falls back to the generic message", () => {
    expect(errorKey(new Error("SQLITE_BUSY: database is locked"))).toBe("errors.generic")
    expect(errorKey(undefined)).toBe("errors.generic")
    expect(isUnavailable(new Error("boom"))).toBe(false)
  })
})
