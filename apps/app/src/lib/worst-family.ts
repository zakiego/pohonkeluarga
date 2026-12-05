import type { ParentLink, Partnership } from "./family"
import { blendedFamily } from "@/components/tree/layout-scenarios"
import { demoLinks, demoPartnerships, demoPeople } from "./demo-family"
import type { PersonView } from "./person"
import type { DevDataMode } from "@/components/dev-data-toggle"

// Worst-case data for the dev-only data toggle (`?data=worst` and friends).
// Every value is something a real family could enter, or the longest value
// the server accepts (see `server/people.ts`). Nothing here ships: the toggle
// that reads it only renders in development.


function person(id: string, name: string, extra: Partial<PersonView> = {}): PersonView {
  return {
    id,
    name,
    nicknames: [],
    gender: "unknown",
    birthDate: null,
    birthOrder: null,
    birthPlace: null,
    deceased: false,
    deathDate: null,
    deathPlace: null,
    notes: null,
    photoKey: null,
    ...extra,
  }
}

// 120 characters, the server's limit for a name.
const longestName =
  "Prof. Dr. Ir. H. Raden Mas Muhammad Fadhlurrahman Abdurrahman Hadiningrat Kusumawardhana Al-Banjari, S.H., M.Kn., Ph.D."
// 120 characters, the limit for a place.
const longestPlace =
  "Desa Sungai Paring, Kecamatan Martapura Kota, Kabupaten Banjar, Provinsi Kalimantan Selatan, Indonesia (dekat pasar)"
// A link pasted into the notes: no spaces, nowhere to wrap.
const pastedLink =
  "https://www.google.com/maps/place/Masjid+Agung+Al-Karomah+Martapura/@-3.4128363,114.8553311,17z/data=!3m1!4b1!4m6!3m5!1s0x2de6810c8a5b"
const longNotes = [
  "Makam di pemakaman keluarga belakang masjid, baris ketiga dari kiri.",
  pastedLink,
  "Cerita dari Nenek: ".concat(
    "beliau pindah dari Martapura ke Banjarmasin waktu banjir besar, lalu membuka toko kain di Pasar Sudimampir. ".repeat(30),
  ),
].join("\n\n")

export const worstPeople: PersonView[] = [
  person("w-root", longestName, {
    gender: "male",
    birthDate: "1901",
    birthPlace: longestPlace,
    deceased: true,
    deathDate: null,
    deathPlace: pastedLink.slice(0, 120),
    notes: longNotes,
  }),
  // Four wives: legal, and in the old generations, common.
  person("w-wife1", "Siti Khadijah binti Haji Abdullah Syarif", { gender: "female", birthDate: "1905" }),
  person("w-wife2", "Nguyễn Thị Hương", { gender: "female", birthDate: "1910-11" }),
  person("w-wife3", "林美玲", { gender: "female", birthDate: "1912" }),
  person("w-wife4", "عائشة بنت محمد", { gender: "female", deceased: true }),
  // Children: a one-letter name, an emoji-first name, a suffix, a 60-char
  // main nickname that replaces the name on the card, plus a long list.
  person("w-c1", "Jo", { gender: "male", birthDate: "1925" }),
  person("w-c2", "🌸 Melati Putri", { gender: "female", birthDate: "1927-04-21" }),
  person("w-c3", "H. Ahmad Dahlan, S.Pd.I.", { gender: "male", birthDate: "1929" }),
  person("w-c4", "Abdul Muthalib", {
    gender: "male",
    birthDate: "1931",
    nicknames: [
      "Kai Haji Muthalib yang punya toko kain di Pasar Sudimampir",
      "Abah Ulih",
      "Pak Haji",
      "Kai Tuha",
      "Julak Muthalib",
      "Om Dul",
    ],
  }),
  person("w-c5", "สมชาย ใจดี", { gender: "male", birthDate: "1933" }),
  person("w-c6", "Oetari", { gender: "female", deceased: true, deathDate: "1945" }),
  ...Array.from({ length: 8 }, (_, i) =>
    person(`w-c${7 + i}`, ["Ahmad", "Fatimah", "Zainab", "Umar", "Ali", "Hafsah", "Yusuf", "Maryam"][i]!, {
      gender: i % 2 ? "female" : "male",
      birthDate: String(1935 + i * 2),
    }),
  ),
  // A partner with no name beyond one word and no dates at all.
  person("w-c1p", "Ijah", { gender: "female" }),
  // A son with three wives, so a child row holds a multi-partner unit.
  person("w-c3a", "Halimah", { gender: "female", birthDate: "1932" }),
  person("w-c3b", "Rusmini", { gender: "female", birthDate: "1934" }),
  person("w-c3c", "Siti Rahmah", { gender: "female", birthDate: "1936" }),
  // Seven more generations down Jo's line, so the canvas gets deep.
  ...Array.from({ length: 7 }, (_, i) =>
    person(`w-g${i + 3}`, `Keturunan Generasi ${i + 3} Bani Fadhlurrahman`, { birthDate: String(1950 + i * 22) }),
  ),
]

let linkId = 0
const link = (parentId: string, childId: string, kind = "biological"): ParentLink => ({
  id: `wl${++linkId}`,
  parentId,
  childId,
  kind,
})
let pairId = 0
const pair = (a: string, b: string, extra: Partial<Partnership> = {}): Partnership => {
  const [personAId, personBId] = a < b ? [a, b] : [b, a]
  return { id: `wp${++pairId}`, personAId, personBId, startDate: null, endDate: null, endReason: null, ...extra }
}

export const worstLinks: ParentLink[] = [
  ...["w-c1", "w-c2", "w-c3"].flatMap((c) => [link("w-root", c), link("w-wife1", c)]),
  ...["w-c4", "w-c5"].flatMap((c) => [link("w-root", c), link("w-wife2", c)]),
  ...["w-c6", "w-c7", "w-c8"].flatMap((c) => [link("w-root", c), link("w-wife3", c)]),
  link("w-root", "w-c9", "step"),
  link("w-wife4", "w-c9"),
  ...Array.from({ length: 5 }, (_, i) => link("w-root", `w-c${10 + i}`, i === 0 ? "adopted" : "biological")),
  link("w-c1", "w-g3"),
  link("w-c1p", "w-g3"),
  ...Array.from({ length: 6 }, (_, i) => link(`w-g${i + 3}`, `w-g${i + 4}`)),
]

export const worstPartnerships: Partnership[] = [
  pair("w-root", "w-wife1", { startDate: "1923-08-17" }),
  pair("w-root", "w-wife2", { startDate: "1930", endReason: "divorced", endDate: "1934" }),
  pair("w-root", "w-wife3", { startDate: "1931" }),
  pair("w-root", "w-wife4", { endReason: "widowed" }),
  pair("w-c1", "w-c1p"),
  pair("w-c3", "w-c3a"),
  pair("w-c3", "w-c3b"),
  pair("w-c3", "w-c3c"),
]

// 1,000 people: ten children per couple, three generations deep, which is
// what a well-kept big family tree reaches.
export function hugeFamily(): { people: PersonView[]; links: ParentLink[]; partnerships: Partnership[] } {
  const people: PersonView[] = []
  const links: ParentLink[] = []
  const partnerships: Partnership[] = []
  let n = 0
  const add = (depth: number) => {
    const id = `h${n++}`
    people.push(person(id, `Anggota Keluarga Nomor ${n.toLocaleString("id")}`, { birthDate: String(1900 + depth * 25) }))
    return id
  }
  const grow = (id: string, depth: number) => {
    if (depth >= 3 || people.length >= 1000) return
    const partner = add(depth)
    partnerships.push(pair(id, partner))
    for (let i = 0; i < 9 && people.length < 1000; i++) {
      const child = add(depth + 1)
      links.push(link(id, child), link(partner, child))
      grow(child, depth + 1)
    }
  }
  grow(add(0), 0)
  return { people, links, partnerships }
}

export const worstTreeName = "Keluarga Besar Bani Haji Abdurrahman bin Muhammad Yusuf Al-Banjari, Martapura"


// The trees list: an 80-character name, a count of exactly 1, zero, and a big one.
export const worstTrees = [
  { id: "wt1", name: worstTreeName, people: 12480, role: "owner" as const },
  { id: "wt2", name: "Keluarga Jo", people: 1, role: "viewer" as const },
  { id: "wt3", name: "林家族谱", people: 0, role: "editor" as const },
  {
    id: "wt4",
    name: "Silsilah-Keluarga-Besar-Kusumawardhana-Hadiningrat-dari-Kotagede-Yogyakarta-1850",
    people: 342,
    role: "editor" as const,
  },
]

// The members page: long names, an unbreakable email, a pending invite with
// a long address.
export const worstMembers = {
  members: [
    {
      userId: "me",
      name: "Aleksandra Wiśniewska-Kowalczyk binti Raden Mas Hadiningrat Kusumawardhana",
      email: "aleksandra.wisniewska-kowalczyk@northwind-industries-holdings.example.com",
      role: "owner" as const,
    },
    {
      userId: "u2",
      name: "Jo",
      email: "jo@x.id",
      role: "viewer" as const,
    },
    {
      userId: "u3",
      name: "🌸 Melati",
      email: "bartholomew.fitzgerald.the.third.of.northwind@northwind-industries-holdings.example.com",
      role: "editor" as const,
    },
  ],
  invites: [
    {
      id: "wi1",
      email: "muhammad.fadhlurrahman.kusumawardhana.hadiningrat@universitas-lambung-mangkurat.ac.id",
      role: "editor" as const,
      createdAt: new Date("2026-12-01"),
    },
  ],
}
// The fixture for each toggle position, shaped like the tree loader's data.
export function fixtureTree(mode: DevDataMode): {
  treeName: string
  people: PersonView[]
  links: ParentLink[]
  partnerships: Partnership[]
} {
  switch (mode) {
    case "demo":
      return { treeName: "Keluarga Besar Rahman", people: demoPeople, links: demoLinks, partnerships: demoPartnerships }
    case "worst":
      return { treeName: worstTreeName, people: worstPeople, links: worstLinks, partnerships: worstPartnerships }
    case "blended":
      return { treeName: "Keluarga Besar Kai Ahmad", ...blendedFamily }
    case "empty":
      return { treeName: "Keluarga Baru", people: [], links: [], partnerships: [] }
    case "one":
      return { treeName: "Keluarga Jo", people: [worstPeople.find((p) => p.id === "w-c1")!], links: [], partnerships: [] }
    case "huge":
      return { treeName: worstTreeName, ...hugeFamily() }
  }
}

export function fixtureTrees(mode: DevDataMode) {
  if (mode === "empty") return []
  if (mode === "one") return [worstTrees[1]!]
  if (mode === "huge")
    return Array.from({ length: 1000 }, (_, i) => ({ ...worstTrees[i % worstTrees.length]!, id: `wt-h${i}` }))
  if (mode === "demo") return [{ id: "demo", name: "Keluarga Besar Rahman", people: demoPeople.length, role: "owner" as const }]
  if (mode === "blended") return [{ id: "blended", name: "Keluarga Besar Kai Ahmad", people: blendedFamily.people.length, role: "owner" as const }]
  return worstTrees
}
