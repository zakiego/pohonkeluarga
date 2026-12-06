import { sql } from "drizzle-orm"
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
    .$onUpdate(() => new Date())

// Better Auth's core tables. The property names are the fields Better Auth
// reads, so keep them as they are.

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
)

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
)

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

// Better Auth's device authorization plugin: the desktop app signs in by
// showing a code that the person approves in their browser.
export const deviceCode = sqliteTable(
  "device_code",
  {
    id: text("id").primaryKey(),
    deviceCode: text("device_code").notNull(),
    userCode: text("user_code").notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    status: text("status").notNull(),
    lastPolledAt: integer("last_polled_at", { mode: "timestamp_ms" }),
    pollingInterval: integer("polling_interval"),
    clientId: text("client_id"),
    scope: text("scope"),
  },
  (t) => [uniqueIndex("device_code_device_code_idx").on(t.deviceCode), uniqueIndex("device_code_user_code_idx").on(t.userCode)],
)

// The family tree.

export const tree = sqliteTable("tree", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  // The person the tree opens on. Set null when that person is deleted.
  rootPersonId: text("root_person_id"),
  createdBy: text("created_by")
    .notNull()
    .references(() => user.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const roles = ["viewer", "editor", "owner"] as const
export type Role = (typeof roles)[number]

export const treeMember = sqliteTable(
  "tree_member",
  {
    treeId: text("tree_id")
      .notNull()
      .references(() => tree.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: roles }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.treeId, t.userId] }), index("tree_member_user_idx").on(t.userId)],
)

export const treeInvite = sqliteTable(
  "tree_invite",
  {
    id: text("id").primaryKey(),
    treeId: text("tree_id")
      .notNull()
      .references(() => tree.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role", { enum: roles }).notNull(),
    // Only the SHA-256 of the link token is stored, so a database read can't
    // be turned into a working invite link.
    tokenHash: text("token_hash").notNull().unique(),
    invitedBy: text("invited_by")
      .notNull()
      .references(() => user.id),
    acceptedAt: integer("accepted_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("tree_invite_tree_idx").on(t.treeId), index("tree_invite_email_idx").on(t.email)],
)

// A link that opens a tree without an account. Only the SHA-256 of the token
// is stored, like invites. `role` is always "viewer" for now; it's a column so
// links that can edit don't need another migration.
export const treeShareLink = sqliteTable(
  "tree_share_link",
  {
    id: text("id").primaryKey(),
    treeId: text("tree_id")
      .notNull()
      .references(() => tree.id, { onDelete: "cascade" }),
    role: text("role", { enum: roles }).notNull().default("viewer"),
    tokenHash: text("token_hash").notNull().unique(),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Null means the link never expires.
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("tree_share_link_tree_idx").on(t.treeId)],
)

export const genders = ["male", "female", "unknown"] as const
export type Gender = (typeof genders)[number]

export const person = sqliteTable(
  "person",
  {
    id: text("id").primaryKey(),
    treeId: text("tree_id")
      .notNull()
      .references(() => tree.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // What family calls them, most used first. The first one shows on the tree card, under the name.
    nicknames: text("nicknames", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    gender: text("gender", { enum: genders }).notNull().default("unknown"),
    // Partial dates: "1950", "1950-08" or "1950-08-17" (see lib/partial-date.ts).
    birthDate: text("birth_date"),
    // Their place among their siblings, 1 for the eldest. Sorts siblings when
    // birth dates are unknown, and wins over them when both are set.
    birthOrder: integer("birth_order"),
    birthPlace: text("birth_place"),
    deceased: integer("deceased", { mode: "boolean" }).notNull().default(false),
    deathDate: text("death_date"),
    deathPlace: text("death_place"),
    notes: text("notes"),
    photoKey: text("photo_key"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("person_tree_idx").on(t.treeId)],
)

export const parentKinds = ["biological", "adopted", "step"] as const
export type ParentKind = (typeof parentKinds)[number]

export const parentChild = sqliteTable(
  "parent_child",
  {
    id: text("id").primaryKey(),
    treeId: text("tree_id")
      .notNull()
      .references(() => tree.id, { onDelete: "cascade" }),
    parentId: text("parent_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    childId: text("child_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: parentKinds }).notNull().default("biological"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("parent_child_pair_idx").on(t.parentId, t.childId),
    index("parent_child_tree_idx").on(t.treeId),
    index("parent_child_child_idx").on(t.childId),
  ],
)

export const partnershipEnds = ["divorced", "widowed"] as const
export type PartnershipEnd = (typeof partnershipEnds)[number]

export const partnership = sqliteTable(
  "partnership",
  {
    id: text("id").primaryKey(),
    treeId: text("tree_id")
      .notNull()
      .references(() => tree.id, { onDelete: "cascade" }),
    // Stored with personAId < personBId so a pair has one row.
    personAId: text("person_a_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    personBId: text("person_b_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    startDate: text("start_date"),
    endDate: text("end_date"),
    endReason: text("end_reason", { enum: partnershipEnds }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("partnership_pair_idx").on(t.personAId, t.personBId),
    index("partnership_tree_idx").on(t.treeId),
  ],
)

// Personal tokens for the MCP server. Only the SHA-256 of a token is stored;
// the token itself is shown once when it's made.
export const apiToken = sqliteTable(
  "api_token",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    // The first characters, so people can tell their tokens apart.
    prefix: text("prefix").notNull(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("api_token_user_idx").on(t.userId)],
)
