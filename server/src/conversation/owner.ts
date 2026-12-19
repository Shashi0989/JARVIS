import type { PrismaClient } from "../db/prisma.js";

/**
 * Until sign-in exists (Milestone 5) there is one local owner, and every conversation
 * belongs to them. This fixed id is replaced by the signed-in user later.
 */
export const OWNER_USER_ID = "00000000-0000-4000-8000-000000000001";

export async function ensureOwner(prisma: PrismaClient): Promise<string> {
  await prisma.user.upsert({
    where: { id: OWNER_USER_ID },
    update: {},
    create: { id: OWNER_USER_ID, displayName: "Owner" },
  });
  return OWNER_USER_ID;
}
