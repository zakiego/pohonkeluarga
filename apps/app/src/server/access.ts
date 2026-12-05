import { and, eq } from "drizzle-orm"
import { requireUser, type SessionUser } from "./auth"
import { getDb, type Db } from "./db/client"
import { treeMember, type Role } from "./db/schema"

const rank: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 }

export function roleAtLeast(role: Role, min: Role): boolean {
  return rank[role] >= rank[min]
}

// A failure the client shows as a message. `code` is a key in the i18n
// messages under "errors".
export class AppError extends Error {
  constructor(
    public code: "not_found" | "forbidden" | "invalid" | "conflict",
    message?: string,
  ) {
    super(message ?? code)
  }
}

export type TreeAccess = { db: Db; user: SessionUser; role: Role }

// Every server function that touches a tree calls this first. A tree the user
// isn't a member of answers not_found, so its existence doesn't leak.
export async function requireTreeRole(treeId: string, min: Role): Promise<TreeAccess> {
  const user = await requireUser()
  const db = await getDb()
  const member = await db.query.treeMember.findFirst({
    where: and(eq(treeMember.treeId, treeId), eq(treeMember.userId, user.id)),
  })
  if (!member) throw new AppError("not_found")
  if (!roleAtLeast(member.role, min)) throw new AppError("forbidden")
  return { db, user, role: member.role }
}
