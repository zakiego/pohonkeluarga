// The keys that open person search on the tree page: Command+F or Command+K on
// a Mac, Ctrl+F or Ctrl+K everywhere else. Find is what people press to look
// for a name on a page, and the canvas has no text the browser could find.
export type ShortcutKey = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">

export function isSearchShortcut(event: ShortcutKey, mac: boolean): boolean {
  if (event.altKey || event.shiftKey) return false
  const mod = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
  if (!mod) return false
  const key = event.key.toLowerCase()
  return key === "f" || key === "k"
}

export function isMacPlatform(platform: string): boolean {
  return /mac|iphone|ipad|ipod/i.test(platform)
}
