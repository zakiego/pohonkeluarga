import type { ParentLink, Partnership } from "./family"

// A made-up family for tests, the docs screenshots and local development.
// Every name, date and place here is invented.

export type DemoPerson = {
  id: string
  name: string
  nicknames: string[]
  gender: "male" | "female" | "unknown"
  birthDate: string | null
  birthOrder: number | null
  birthPlace: string | null
  deceased: boolean
  deathDate: string | null
  deathPlace: string | null
  notes: string | null
  photoKey: string | null
}

function p(
  id: string,
  name: string,
  gender: DemoPerson["gender"],
  birthDate: string | null,
  extra: Partial<DemoPerson> = {},
): DemoPerson {
  return {
    id,
    name,
    nicknames: [],
    gender,
    birthDate,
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

const dead = (deathDate: string | null, deathPlace: string | null = null) => ({
  deceased: true,
  deathDate,
  deathPlace,
})

export const demoPeople: DemoPerson[] = [
  p("rahman", "Abdul Rahman", "male", "1921", { ...dead("1989-04-02", "Martapura"), birthPlace: "Martapura" }),
  p("aminah", "Siti Aminah", "female", "1925", dead("2001")),
  p("hasan", "Hasan Rahman", "male", "1946-01-20", { ...dead("2015-09-11", "Banjarmasin"), nicknames: ["Abah", "Kai Hasan"] }),
  p("fatimah", "Fatimah", "female", "1950-06", { nicknames: ["Umak", "Nini"] }),
  p("rukayah", "Rukayah", "female", "1949"),
  p("junaidi", "Junaidi", "male", "1945", dead("2010")),
  p("usman", "Usman Rahman", "male", "1952-11-03"),
  p("nurul", "Nurul Huda", "female", "1955"),
  p("dewi", "Dewi Anggraini", "female", "1960-02-14"),
  p("wahyu", "Wahyu Santoso", "male", "1950"),
  p("endang", "Endang Lestari", "female", "1953"),
  p("budi", "Budi Rahman", "male", "1975-03-12", { birthPlace: "Banjarmasin", nicknames: ["Budi"] }),
  p("sari", "Sari Wulandari", "female", "1978-10-30", { birthPlace: "Yogyakarta" }),
  p("rina", "Rina Rahman", "female", "1979-05-08"),
  p("agus", "Agus Prasetyo", "male", "1977"),
  p("dimas", "Dimas Rahman", "male", "1983-12-01"),
  p("fajar", "Fajar Junaidi", "male", "1972"),
  p("wulan", "Wulan Sari", "female", "1974"),
  p("lestari", "Lestari", "female", "1976"),
  p("rizky", "Rizky Usman", "male", "1980"),
  p("putri", "Putri Usman", "female", "1990-08-17"),
  p("aditya", "Aditya Rahman", "male", "2003-07-21"),
  p("nadia", "Nadia Rahman", "female", "2006-01-09"),
  p("bagas", "Bagas", "male", "2010"),
  p("fadhil", "Muhammad Fadhil Ramadhan Kusumawardhana", "male", "2008-09-25", { nicknames: ["Fadhil", "Adil"] }),
  p("galih", "Galih Junaidi", "male", "1999"),
  p("ayu", "Ayu Kartika", "female", "2000"),
  p("kirana", "Kirana", "female", "2024-02"),
]

let n = 0
const link = (parentId: string, childId: string, kind = "biological"): ParentLink => ({
  id: `l${++n}`,
  parentId,
  childId,
  kind,
})
const parents = (a: string, b: string, ...children: string[]) => children.flatMap((c) => [link(a, c), link(b, c)])

export const demoLinks: ParentLink[] = [
  ...parents("rahman", "aminah", "hasan", "rukayah", "usman"),
  ...parents("hasan", "fatimah", "budi", "rina", "dimas"),
  ...parents("junaidi", "rukayah", "fajar", "lestari"),
  ...parents("usman", "nurul", "rizky"),
  ...parents("usman", "dewi", "putri"),
  ...parents("wahyu", "endang", "sari"),
  ...parents("budi", "sari", "aditya", "nadia"),
  link("budi", "bagas", "adopted"),
  link("sari", "bagas", "adopted"),
  ...parents("agus", "rina", "fadhil"),
  ...parents("fajar", "wulan", "galih"),
  ...parents("galih", "ayu", "kirana"),
]

let m = 0
const couple = (
  a: string,
  b: string,
  extra: Partial<Pick<Partnership, "startDate" | "endDate" | "endReason">> = {},
): Partnership => {
  const [personAId, personBId] = a < b ? [a, b] : [b, a]
  return { id: `m${++m}`, personAId, personBId, startDate: null, endDate: null, endReason: null, ...extra }
}

export const demoPartnerships: Partnership[] = [
  couple("rahman", "aminah", { startDate: "1944", endReason: "widowed", endDate: "1989-04-02" }),
  couple("hasan", "fatimah", { startDate: "1973-08" }),
  couple("junaidi", "rukayah", { startDate: "1970" }),
  couple("usman", "nurul", { startDate: "1978", endDate: "1985", endReason: "divorced" }),
  couple("usman", "dewi", { startDate: "1988-06-12" }),
  couple("wahyu", "endang"),
  couple("budi", "sari", { startDate: "2001-12-15" }),
  couple("agus", "rina", { startDate: "2005" }),
  couple("fajar", "wulan"),
  couple("galih", "ayu", { startDate: "2022" }),
]
