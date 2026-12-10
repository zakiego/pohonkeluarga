interface ImportMetaEnv {
  // True in the Cloudflare Workers build. See vite.config.ts.
  readonly WORKERS: boolean
}

// The parts of the Workers runtime the Workers build uses
// (src/server/db/workers.ts, src/server/password-*.ts).
declare module "cloudflare:workers" {
  export const env: unknown
  export abstract class DurableObject {
    constructor(ctx: unknown, env: unknown)
  }
}
