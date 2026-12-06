import { describe, expect, it } from "vitest"
import { isMacPlatform, isSearchShortcut } from "./search-shortcut"

const press = (key: string, mods: { meta?: boolean; ctrl?: boolean; alt?: boolean; shift?: boolean } = {}) => ({
  key,
  metaKey: Boolean(mods.meta),
  ctrlKey: Boolean(mods.ctrl),
  altKey: Boolean(mods.alt),
  shiftKey: Boolean(mods.shift),
})

describe("isSearchShortcut", () => {
  it("takes Command+F and Command+K on a Mac", () => {
    expect(isSearchShortcut(press("f", { meta: true }), true)).toBe(true)
    expect(isSearchShortcut(press("k", { meta: true }), true)).toBe(true)
    expect(isSearchShortcut(press("F", { meta: true }), true)).toBe(true)
  })

  it("takes Ctrl+F and Ctrl+K elsewhere", () => {
    expect(isSearchShortcut(press("f", { ctrl: true }), false)).toBe(true)
    expect(isSearchShortcut(press("k", { ctrl: true }), false)).toBe(true)
  })

  it("leaves the other modifier alone", () => {
    expect(isSearchShortcut(press("f", { ctrl: true }), true)).toBe(false)
    expect(isSearchShortcut(press("f", { meta: true }), false)).toBe(false)
  })

  it("leaves other keys and combinations alone", () => {
    expect(isSearchShortcut(press("f"), true)).toBe(false)
    expect(isSearchShortcut(press("g", { meta: true }), true)).toBe(false)
    expect(isSearchShortcut(press("f", { meta: true, shift: true }), true)).toBe(false)
    expect(isSearchShortcut(press("f", { ctrl: true, alt: true }), false)).toBe(false)
  })
})

describe("isMacPlatform", () => {
  it("knows Apple platforms", () => {
    expect(isMacPlatform("MacIntel")).toBe(true)
    expect(isMacPlatform("macOS")).toBe(true)
    expect(isMacPlatform("iPhone")).toBe(true)
    expect(isMacPlatform("Win32")).toBe(false)
    expect(isMacPlatform("Linux x86_64")).toBe(false)
  })
})
