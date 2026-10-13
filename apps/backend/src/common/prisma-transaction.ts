import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

export function isPrismaError(error: unknown, ...codes: string[]) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    codes.includes(error.code)
  );
}

export async function runSerializableTransaction<T>(
  prisma: PrismaService,
  operation: (transaction: Prisma.TransactionClient) => Promise<T>,
  maxRetries = 2,
) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (!isPrismaError(error, 'P2034') || attempt >= maxRetries) throw error;
    }
  }
}
