// Hard family shapes for the layout tests: the ones that make lines cross or
// hide a link. Each one is something a real family records.
import type { ParentLink, Partnership } from "@/lib/family"
import type { PersonView } from "@/lib/person"
import { buildFamily, type Family } from "./family"

type Spec = {
  people: [id: string, gender: "male" | "female", birth?: string][]
  // Marriages: [a, b] or [a, b, "divorced" | "widowed"].
  marriages: [string, string, ("divorced" | "widowed")?][]
  // [parents, children, kind?]
  kids: [string[], string[], string?][]
}

function raw({ people, marriages, kids }: Spec, names: Record<string, string> = {}) {
  const persons = people.map(
    ([id, gender, birth]) =>
      ({
        id,
        name: "",
        nicknames: [names[id] ?? id],
        gender,
        birthDate: birth ?? null,
        birthOrder: null,
        birthPlace: null,
        deceased: false,
        deathDate: null,
        deathPlace: null,
        notes: null,
        photoKey: null,
      }) as PersonView,
  )
  const links: ParentLink[] = kids.flatMap(([parents, children, kind]) =>
    parents.flatMap((parentId) => children.map((childId) => ({ id: `${parentId}>${childId}`, parentId, childId, kind: kind ?? "biological" }))),
  )
  const partnerships: Partnership[] = marriages.map(([a, b, end], i) => ({
    id: `m${i}`,
    personAId: a < b ? a : b,
    personBId: a < b ? b : a,
    startDate: null,
    endDate: null,
    endReason: end ?? null,
  }))
  return { people: persons, links, partnerships }
}

function make(spec: Spec): Family {
  const { people, links, partnerships } = raw(spec)
  return buildFamily(people, links, partnerships)
}

export type Scenario = { name: string; family: Family; roots: string[]; focus?: string }

export const scenarios: Scenario[] = [
  {
    // Four wives at once, each with children, plus an adopted child.
    name: "four wives",
    roots: ["h"],
    family: make({
      people: [["h", "male", "1930"], ["w1", "female"], ["w2", "female"], ["w3", "female"], ["w4", "female"],
        ["a1", "male", "1950"], ["a2", "female", "1952"], ["b1", "male", "1951"], ["b2", "male", "1955"], ["b3", "female", "1958"],
        ["c1", "female", "1953"], ["d1", "male", "1960"], ["d2", "female", "1962"], ["e1", "male", "1965"]],
      marriages: [["h", "w1"], ["h", "w2"], ["h", "w3", "divorced"], ["h", "w4"]],
      kids: [[["h", "w1"], ["a1", "a2"]], [["h", "w2"], ["b1", "b2", "b3"]], [["h", "w3"], ["c1"]], [["h", "w4"], ["d1", "d2"]], [["h"], ["e1"], "adopted"]],
    }),
  },
  {
    // A mother married three times, the middle husband also remarried,
    // children from every marriage, and grandchildren under the eldest.
    name: "chain of remarriages",
    roots: ["m"],
    family: make({
      people: [["m", "female", "1950"], ["x1", "male"], ["x2", "male"], ["x3", "male"], ["x2w", "female"],
        ["k1", "female", "1970"], ["k2", "male", "1975"], ["k3", "male", "1980"], ["k4", "female", "1985"], ["k5", "male", "1990"], ["s1", "male", "1988"],
        ["k1h", "male"], ["g1", "male", "1995"], ["g2", "female", "1998"]],
      marriages: [["m", "x1", "divorced"], ["m", "x2", "divorced"], ["m", "x3"], ["x2", "x2w"], ["k1", "k1h"]],
      kids: [[["m", "x1"], ["k1", "k2"]], [["m", "x2"], ["k3"]], [["m", "x3"], ["k4", "k5"]], [["x2", "x2w"], ["s1"]], [["k1", "k1h"], ["g1", "g2"]]],
    }),
  },
  {
    // First cousins who married: the wife's parents are in the same branch.
    name: "cousin marriage",
    roots: ["g"],
    family: make({
      people: [["g", "male", "1920"], ["gw", "female"], ["p1", "male", "1945"], ["p1w", "female"], ["p2", "female", "1948"], ["p2h", "male"],
        ["a", "male", "1970"], ["a2", "female", "1972"], ["b", "female", "1973"], ["b2", "male", "1976"], ["k", "male", "2000"], ["k2", "female", "2003"]],
      marriages: [["g", "gw"], ["p1", "p1w"], ["p2", "p2h"], ["a", "b"]],
      kids: [[["g", "gw"], ["p1", "p2"]], [["p1", "p1w"], ["a", "a2"]], [["p2", "p2h"], ["b", "b2"]], [["a", "b"], ["k", "k2"]]],
    }),
  },
  {
    // A grandmother adopted her grandson, so he has a parent and a
    // grandparent as parents in one branch.
    name: "grandparent adoption",
    roots: ["gm"],
    family: make({
      people: [["gm", "female", "1940"], ["gp", "male"], ["d", "female", "1962"], ["s", "male", "1965"], ["dh", "male"],
        ["c", "male", "1985"], ["c2", "female", "1988"]],
      marriages: [["gm", "gp"], ["d", "dh"]],
      kids: [[["gm", "gp"], ["d", "s"]], [["d", "dh"], ["c", "c2"]], [["gm", "gp"], ["c"], "adopted"]],
    }),
  },
  {
    // Two brothers married two sisters, and their children.
    name: "brothers marry sisters",
    roots: ["xf", "yf"],
    focus: "c1",
    family: make({
      people: [["xf", "male", "1930"], ["xm", "female"], ["yf", "male", "1932"], ["ym", "female"],
        ["x1", "male", "1955"], ["x2", "male", "1958"], ["x3", "female", "1960"], ["y1", "female", "1957"], ["y2", "female", "1960"], ["y3", "male", "1963"],
        ["c1", "male", "1980"], ["c2", "female", "1982"], ["d1", "female", "1984"], ["d2", "male", "1987"]],
      marriages: [["xf", "xm"], ["yf", "ym"], ["x1", "y1"], ["x2", "y2"]],
      kids: [[["xf", "xm"], ["x1", "x2", "x3"]], [["yf", "ym"], ["y1", "y2", "y3"]], [["x1", "y1"], ["c1", "c2"]], [["x2", "y2"], ["d1", "d2"]]],
    }),
  },
  {
    // Parents who never married, the father later married someone else,
    // and both families have children.
    name: "unmarried parents, then marriage",
    roots: ["f"],
    family: make({
      people: [["f", "male", "1960"], ["gf", "female"], ["w", "female"], ["u", "male", "1980"], ["v1", "female", "1985"], ["v2", "male", "1988"], ["wx", "male"], ["wk", "female", "1979"]],
      marriages: [["f", "w"], ["w", "wx", "divorced"]],
      kids: [[["f", "gf"], ["u"]], [["f", "w"], ["v1", "v2"]], [["w", "wx"], ["wk"]]],
    }),
  },
  {
    // A wide family: eight children, each married with children, one
    // remarried, so the rows get long and the fans overlap.
    name: "wide and remarried",
    roots: ["r"],
    family: make({
      people: [["r", "male", "1920"], ["rw", "female"],
        ...Array.from({ length: 8 }, (_, i) => [`c${i}`, i % 2 ? "female" : "male", String(1945 + i * 2)] as [string, "male" | "female", string]),
        ...Array.from({ length: 8 }, (_, i) => [`c${i}p`, i % 2 ? "male" : "female"] as [string, "male" | "female"]),
        ["c3q", "male"],
        ...Array.from({ length: 8 }, (_, i) => [`g${i}a`, "male", "1970"] as [string, "male", string]),
        ...Array.from({ length: 8 }, (_, i) => [`g${i}b`, "female", "1973"] as [string, "female", string]),
        ["g3c", "male", "1980"]],
      marriages: [["r", "rw"], ...Array.from({ length: 8 }, (_, i) => [`c${i}`, `c${i}p`] as [string, string]), ["c3", "c3q"]],
      kids: [[["r", "rw"], Array.from({ length: 8 }, (_, i) => `c${i}`)],
        ...Array.from({ length: 8 }, (_, i) => [[`c${i}`, `c${i}p`], [`g${i}a`, `g${i}b`]] as [string[], string[]]),
        [["c3", "c3q"], ["g3c"]]],
    }),
  },
  {
    // Both sides: the father was married before and has children from it,
    // the mother remarried after him, and the parents' children sit in the
    // middle.
    name: "both sides with half siblings",
    roots: ["pf"],
    focus: "me",
    family: make({
      people: [["pf", "male", "1920"], ["pm", "female"], ["mf", "male", "1925"], ["mm", "female"],
        ["dad", "male", "1950"], ["dadx", "female"], ["uncle", "male", "1952"], ["mom", "female", "1955"], ["momy", "male"], ["aunt", "female", "1957"],
        ["half1", "male", "1972"], ["half2", "female", "1974"], ["me", "male", "1980"], ["sis", "female", "1983"], ["half3", "female", "1990"],
        ["cous1", "male", "1978"], ["cous2", "female", "1982"]],
      marriages: [["pf", "pm"], ["mf", "mm"], ["dad", "dadx", "divorced"], ["dad", "mom", "divorced"], ["mom", "momy"]],
      kids: [[["pf", "pm"], ["dad", "uncle"]], [["mf", "mm"], ["mom", "aunt"]], [["dad", "dadx"], ["half1", "half2"]],
        [["dad", "mom"], ["me", "sis"]], [["mom", "momy"], ["half3"]], [["uncle"], ["cous1"]], [["aunt"], ["cous2"]]],
    }),
  },
  {
    // Yours, mine and ours: a father with children from his first marriage,
    // a second wife with children from hers, and children together.
    name: "yours mine ours",
    roots: ["gp"],
    family: make({
      people: [["gp", "male", "1930"], ["gm", "female"], ["h", "male", "1955"], ["w1", "female"], ["w2", "female"], ["wx", "male"],
        ["a", "male", "1978"], ["b", "female", "1980"], ["c", "female", "1979"], ["d", "male", "1982"], ["e", "male", "1990"], ["f", "female", "1993"],
        ["hsis", "female", "1958"], ["hsisk", "male", "1985"]],
      marriages: [["gp", "gm"], ["h", "w1", "divorced"], ["h", "w2"], ["w2", "wx", "divorced"]],
      kids: [[["gp", "gm"], ["h", "hsis"]], [["h", "w1"], ["a", "b"]], [["w2", "wx"], ["c", "d"]], [["h", "w2"], ["e", "f"]], [["hsis"], ["hsisk"]]],
    }),
  },
  {
    // Turun ranjang: after his wife died, a man married her younger sister,
    // and both sisters had children with him.
    name: "married late wife's sister",
    roots: ["sf"],
    family: make({
      people: [["sf", "male", "1925"], ["sm", "female"], ["s1", "female", "1950"], ["s2", "female", "1953"], ["s3", "male", "1956"], ["h", "male", "1948"],
        ["k1", "male", "1972"], ["k2", "female", "1975"], ["k3", "male", "1982"], ["k4", "female", "1985"], ["s3w", "female"], ["s3k", "male", "1980"]],
      marriages: [["sf", "sm"], ["s1", "h", "widowed"], ["s2", "h"], ["s3", "s3w"]],
      kids: [[["sf", "sm"], ["s1", "s2", "s3"]], [["s1", "h"], ["k1", "k2"]], [["s2", "h"], ["k3", "k4"]], [["s3", "s3w"], ["s3k"]]],
    }),
  },
  {
    // A girl adopted by her aunt, with her birth parents in the same branch:
    // she has four parents on the canvas.
    name: "adopted by aunt",
    roots: ["g"],
    family: make({
      people: [["g", "male", "1930"], ["gw", "female"], ["mum", "female", "1955"], ["mumh", "male"], ["aunt", "female", "1952"], ["auntH", "male"],
        ["girl", "female", "1980"], ["boy", "male", "1983"], ["acous", "male", "1978"]],
      marriages: [["g", "gw"], ["mum", "mumh"], ["aunt", "auntH"]],
      kids: [[["g", "gw"], ["mum", "aunt"]], [["mum", "mumh"], ["girl", "boy"]], [["aunt", "auntH"], ["acous"]], [["aunt", "auntH"], ["girl"], "adopted"]],
    }),
  },
]

// One made-up family with every hard case at once, for the dev data toggle
// (`?data=blended`): four wives, a stepchild brought into a marriage, two
// remarriages, a cousin marriage, a grandchild adopted by her grandparents,
// a niece adopted by her aunt, parents who never married, and a widow who
// married again.
export const blendedFamily = raw(
  {
    people: [
      ["ahmad", "male", "1920"], ["siti", "female", "1924"], ["aminah", "female", "1928"], ["halimah", "female", "1930"],
      ["rudi", "male", "1945"], ["rina", "female", "1947"], ["dewi", "female", "1950"], ["hasan", "male", "1949"], ["nur", "female", "1955"],
      ["yusuf", "male", "1948"], ["udin", "male", "1958"],
      ["lina", "female"], ["sari", "female"], ["ilham", "male"], ["joko", "male"], ["agus", "male"], ["wati", "female"], ["nurh", "male"],
      ["fajar", "male", "1968"], ["putri", "female", "1971"], ["bayu", "male", "1980"], ["dina", "female", "1975"],
      ["rizky", "male", "1970"], ["salsa", "female", "1973"], ["raka", "male", "1985"],
      ["nisa", "female", "1972"], ["dimas", "male", "1976"], ["gilang", "male", "1979"],
      ["nurk1", "female", "1978"], ["nurk2", "male", "1983"], ["alif", "male", "1995"], ["zahra", "female", "1998"],
    ],
    marriages: [
      ["ahmad", "siti"], ["ahmad", "aminah", "divorced"], ["ahmad", "halimah"],
      ["rudi", "lina", "divorced"], ["rudi", "sari"], ["rina", "ilham", "widowed"], ["rina", "joko"], ["dewi", "agus"],
      ["nur", "nurh", "widowed"], ["fajar", "nisa"],
    ],
    kids: [
      [["ahmad", "siti"], ["rudi", "rina", "dewi"]],
      [["ahmad", "aminah"], ["hasan"]],
      [["ahmad", "halimah"], ["nur"]],
      [["halimah"], ["yusuf"]],
      [["ahmad"], ["udin"], "adopted"],
      [["rudi", "lina"], ["fajar", "putri"]],
      [["rudi", "sari"], ["bayu"]],
      [["sari"], ["dina"]],
      [["rina", "ilham"], ["rizky", "salsa"]],
      [["rina", "joko"], ["raka"]],
      [["dewi", "agus"], ["nisa", "dimas"]],
      [["hasan", "wati"], ["gilang"]],
      [["nur", "nurh"], ["nurk1", "nurk2"]],
      [["fajar", "nisa"], ["alif", "zahra"]],
      [["ahmad", "siti"], ["salsa"], "adopted"],
      [["dewi", "agus"], ["putri"], "adopted"],
    ],
  },
  {
    ahmad: "Kai Ahmad", siti: "Nini Siti", aminah: "Nini Aminah", halimah: "Nini Halimah",
    rudi: "Abah Rudi", rina: "Mama Rina", dewi: "Acil Dewi", hasan: "Om Hasan", nur: "Acil Nur", yusuf: "Paman Yusuf", udin: "Udin",
    lina: "Mama Lina", sari: "Mama Sari", ilham: "Abah Ilham", joko: "Om Joko", agus: "Om Agus", wati: "Mbak Wati", nurh: "Om Rahmat",
    fajar: "Fajar", putri: "Putri", bayu: "Bayu", dina: "Dina", rizky: "Rizky", salsa: "Salsa", raka: "Raka",
    nisa: "Nisa", dimas: "Dimas", gilang: "Gilang", nurk1: "Laila", nurk2: "Hadi", alif: "Alif", zahra: "Zahra",
  },
)
