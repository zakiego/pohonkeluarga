interface ImportMetaEnv {
  // True in the Cloudflare Workers build. See vite.config.ts.
  readonly WORKERS: boolean
}

// The bindings of a Cloudflare Worker, imported only by src/server/db/workers.ts.
declare module "cloudflare:workers" {
  export const env: unknown
}
