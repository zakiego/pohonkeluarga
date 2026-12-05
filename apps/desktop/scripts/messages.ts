// Writes the web app's messages (apps/app/src/i18n/messages) to messages.json,
// flattened to "section.key", which the desktop app embeds. One copy of every
// string for both apps.
//
//   node scripts/messages.ts           write messages.json
//   node scripts/messages.ts --check   fail when messages.json is out of date
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { en } from "../../app/src/i18n/messages/en.ts"
import { id } from "../../app/src/i18n/messages/id.ts"

function flatten(value: unknown, prefix: string, out: Record<string, string>) {
  if (typeof value === "string") {
    out[prefix] = value
    return out
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) flatten(child, prefix ? `${prefix}.${key}` : key, out)
  return out
}

const sorted = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)))
const json = `${JSON.stringify({ id: sorted(flatten(id, "", {})), en: sorted(flatten(en, "", {})) }, null, 2)}\n`
const file = join(dirname(fileURLToPath(import.meta.url)), "..", "messages.json")

if (process.argv.includes("--check")) {
  let current = ""
  try {
    current = readFileSync(file, "utf8")
  } catch {}
  if (current !== json) {
    console.error("messages.json is out of date: run node scripts/messages.ts in apps/desktop")
    process.exit(1)
  }
  console.log("messages.json is up to date")
} else {
  writeFileSync(file, json)
  console.log(`wrote ${file}`)
}
