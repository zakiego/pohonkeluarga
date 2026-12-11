import { describe, expect, it } from "vitest"
import { loadOrKeep, remember } from "./last-good"

const down = () => Promise.reject(new TypeError("Failed to fetch"))

describe("loadOrKeep", () => {
  it("returns a fresh answer and keeps it", async () => {
    const store = new Map<string, unknown>()
    expect(await loadOrKeep("tree:a", async () => 1, { store, browser: true })).toEqual({ value: 1, stale: false })
    expect(store.get("tree:a")).toBe(1)
  })

  it("gives back the last answer when the server is unreachable", async () => {
    const store = new Map<string, unknown>([["tree:a", { name: "Keluarga Contoh" }]])
    expect(await loadOrKeep("tree:a", down, { store, browser: true })).toEqual({ value: { name: "Keluarga Contoh" }, stale: true })
  })

  it("still fails with nothing kept, or for an error that isn't an outage", async () => {
    const store = new Map<string, unknown>([["tree:a", 1]])
    await expect(loadOrKeep("tree:b", down, { store, browser: true })).rejects.toThrow("Failed to fetch")
    await expect(loadOrKeep("tree:a", () => Promise.reject(new Error("not_found")), { store, browser: true })).rejects.toThrow("not_found")
  })

  it("keeps nothing on the server", async () => {
    const store = new Map<string, unknown>()
    await loadOrKeep("viewer", async () => ({ id: "u1" }), { store, browser: false })
    expect(store.size).toBe(0)
  })
})

describe("remember", () => {
  it("lets a page rendered on the server be kept too", async () => {
    const store = new Map<string, unknown>()
    remember("tree:a", { name: "Keluarga Contoh" }, store)
    expect(await loadOrKeep("tree:a", down, { store, browser: true })).toEqual({ value: { name: "Keluarga Contoh" }, stale: true })
  })
})
