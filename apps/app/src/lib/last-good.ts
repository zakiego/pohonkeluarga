import { isUnavailable } from "./error-message"

const kept = new Map<string, unknown>()

// Keeps an answer the page already has, like one rendered on the server,
// which never went through loadOrKeep in this tab.
export function remember(key: string, value: unknown, store = kept): void {
  store.set(key, value)
}

type Options = { store?: Map<string, unknown>; browser?: boolean }

// Runs a load and remembers its answer in this browser tab. When a later run
// fails because the server can't be reached, the last answer comes back
// marked stale, so a page that already showed something keeps showing it.
// The server never keeps anything here, because one server serves everyone.
export async function loadOrKeep<T>(key: string, load: () => Promise<T>, options: Options = {}): Promise<{ value: T; stale: boolean }> {
  const { store = kept, browser = typeof window !== "undefined" } = options
  try {
    const value = await load()
    if (browser) store.set(key, value)
    return { value, stale: false }
  } catch (error) {
    if (browser && isUnavailable(error) && store.has(key)) return { value: store.get(key) as T, stale: true }
    throw error
  }
}
