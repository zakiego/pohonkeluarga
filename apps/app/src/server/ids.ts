import { createHash, randomBytes } from "node:crypto"

const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz"

// 16 characters from a 36-letter alphabet: about 82 bits, plenty for row ids.
export function newId(): string {
  const bytes = randomBytes(16)
  let id = ""
  for (const byte of bytes) id += alphabet[byte % alphabet.length]
  return id
}

// A secret for an invite link, and the hash that gets stored.
export function newToken(): { token: string; hash: string } {
  const token = randomBytes(24).toString("base64url")
  return { token, hash: hashToken(token) }
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}
