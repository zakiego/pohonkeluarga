import { createMDX } from "fumadocs-mdx/next"

const withMDX = createMDX()

/** @type {import('next').NextConfig} */
const config = {
  // A fully static site: `next build` writes it to out/, and the app's server
  // serves those files at / and /docs (scripts/build.sh). Each page is a
  // folder with an index.html, which is the shape that server resolves.
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
}

export default withMDX(config)
