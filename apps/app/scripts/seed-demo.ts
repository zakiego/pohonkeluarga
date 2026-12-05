// Fills a new tree with the made-up demo family through the MCP endpoint.
// It's how the docs screenshots get their data, and a quick end-to-end check
// of the MCP server.
//
//   PK_URL=http://localhost:4920 PK_TOKEN=pk_... node scripts/seed-demo.ts
import { demoLinks, demoPartnerships, demoPeople } from "../src/lib/demo-family.ts"

const url = `${process.env.PK_URL ?? "http://localhost:4920"}/api/mcp`
const token = process.env.PK_TOKEN
if (!token) throw new Error("Set PK_TOKEN to a token from Settings")

let nextId = 1
async function call(name: string, args: Record<string, unknown>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method: "tools/call", params: { name, arguments: args } }),
  })
  const body = (await response.json()) as {
    result?: { isError?: boolean; structuredContent?: unknown; content: { text: string }[] }
    error?: { message: string }
  }
  if (body.error) throw new Error(`${name}: ${body.error.message}`)
  if (body.result?.isError) throw new Error(`${name}: ${body.result.content[0]?.text}`)
  return body.result!.structuredContent as Record<string, unknown>
}

const { id: treeId } = (await call("create_tree", { name: "Keluarga Besar Rahman" })) as { id: string }
const ids = new Map<string, string>()
for (const p of demoPeople) {
  const { id } = (await call("add_person", {
    tree_id: treeId,
    name: p.name,
    nicknames: p.nicknames,
    gender: p.gender,
    birth_date: p.birthDate ?? undefined,
    birth_place: p.birthPlace,
    deceased: p.deceased,
    death_date: p.deathDate ?? undefined,
    death_place: p.deathPlace,
  })) as { id: string }
  ids.set(p.id, id)
}
for (const l of demoLinks) {
  await call("link_parent", { tree_id: treeId, parent_id: ids.get(l.parentId), child_id: ids.get(l.childId), kind: l.kind })
}
for (const m of demoPartnerships) {
  await call("link_partners", {
    tree_id: treeId,
    person_id: ids.get(m.personAId),
    partner_id: ids.get(m.personBId),
    start_date: m.startDate ?? undefined,
    end_date: m.endDate ?? undefined,
    end_reason: m.endReason ?? undefined,
  })
}
const relation = await call("relationship_between", {
  tree_id: treeId,
  from_person_id: ids.get("budi"),
  to_person_id: ids.get("wahyu"),
})
console.log(`seeded tree ${treeId}: ${demoPeople.length} people; Wahyu is Budi's ${JSON.stringify(relation.relation)}`)
