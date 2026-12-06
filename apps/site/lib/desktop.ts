import { readFileSync } from "node:fs"
import { join } from "node:path"
import { githubUrl } from "./shared"

// The desktop app's version, read from apps/desktop/mygo.json when the site
// builds. The site redeploys with every push to main, so the download page
// follows each desktop release. Server only: it reads the file system.
export const desktopVersion: string = JSON.parse(readFileSync(join(process.cwd(), "../desktop/mygo.json"), "utf8")).version

const release = `${githubUrl}/releases/download/desktop-v${desktopVersion}`

// The files `mygo build` names for each platform (apps/desktop, slug
// pohon-keluarga).
export const desktopDownloads = {
  mac: `${release}/pohon-keluarga-${desktopVersion}.dmg`,
  windows: `${release}/pohon-keluarga-setup-${desktopVersion}-amd64.exe`,
  deb: `${release}/pohon-keluarga_${desktopVersion}_amd64.deb`,
  rpm: `${release}/pohon-keluarga-${desktopVersion}-1.x86_64.rpm`,
  installScript: `${release}/install.sh`,
  releaseNotes: `${githubUrl}/releases/tag/desktop-v${desktopVersion}`,
  allReleases: `${githubUrl}/releases?q=desktop-v&expanded=true`,
}

export type DesktopDownloads = typeof desktopDownloads
