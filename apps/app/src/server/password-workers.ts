import { env } from "cloudflare:workers"

type Hasher = {
  hash(password: string): Promise<string>
  verify(hash: string, password: string): Promise<boolean>
}
type HasherNamespace = { idFromName(name: string): unknown; get(id: unknown): Hasher }

// A few objects, so sign-ins that arrive together hash side by side.
const SHARDS = 4

// Better Auth's password hooks for the Workers build, sending each hash to the
// PasswordHasher Durable Object (password-hasher.ts). Without the binding the
// Worker hashes by itself, which can run past the Free plan's CPU limit.
export function passwordHooks() {
  const hashers = (env as Record<string, unknown>).PASSWORD_HASHER as HasherNamespace | undefined
  if (!hashers) return undefined
  const hasher = () => hashers.get(hashers.idFromName(`hasher-${Math.floor(Math.random() * SHARDS)}`))
  return {
    hash: (password: string) => hasher().hash(password),
    verify: ({ hash, password }: { hash: string; password: string }) => hasher().verify(hash, password),
  }
}
