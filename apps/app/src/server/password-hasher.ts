import { DurableObject } from "cloudflare:workers"
import { hashPassword, verifyPassword } from "better-auth/crypto"

// Workers build only. A password hash costs 65 to 240 ms of CPU, measured on
// Workers Free in December 2026, and a Free request gets 10 ms. A Durable
// Object request gets 30 s, so sign-up and sign-in hash here, with the same
// scrypt settings and hash format as the Docker build.
// vite.config.ts exports this class from the Worker entry.
export class PasswordHasher extends DurableObject {
  hash(password: string): Promise<string> {
    return hashPassword(password)
  }

  verify(hash: string, password: string): Promise<boolean> {
    return verifyPassword({ hash, password })
  }
}
