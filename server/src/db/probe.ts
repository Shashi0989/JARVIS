import type { PrismaClient } from "./prisma.js";

/** Something that can tell whether the database answers. Tests pass a fake. */
export interface DatabaseProbe {
  /** Resolves if the database answered, rejects with the driver's error otherwise. */
  ping(): Promise<void>;
}

export function prismaProbe(prisma: PrismaClient): DatabaseProbe {
  return {
    async ping() {
      await prisma.$queryRaw`SELECT 1`;
    },
  };
}

/** Reject if `promise` takes longer than `ms`. */
export async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
