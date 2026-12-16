import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../generated/prisma/client.js';

export const PRISMA = Symbol('PRISMA');

/** Owns the Prisma client (PostgreSQL via the `pg` driver adapter, e.g. Supabase or Neon). */
export class PrismaService {
  readonly client: PrismaClient;

  constructor(connectionString: string, useSsl: boolean) {
    // Managed Postgres (Supabase, Neon) needs TLS but its certificate chain is not in the
    // system trust store, so certificate verification is relaxed. Keep `sslmode`
    // out of the URL: pg would let it override this option.
    const adapter = new PrismaPg({
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
    });
    this.client = new PrismaClient({ adapter });
  }

  async ping(): Promise<void> {
    await this.client.$queryRaw`SELECT 1`;
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}

export function isLocalDatabase(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}
