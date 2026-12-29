import type { ConnectionOptions } from 'node:tls';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../generated/prisma/client.js';

export const PRISMA = Symbol('PRISMA');

/** Owns the Prisma client (PostgreSQL via the `pg` driver adapter, e.g. Supabase or Neon). */
export class PrismaService {
  readonly client: PrismaClient;

  /** Keep `sslmode` out of the URL: pg would let it override `ssl`. */
  constructor(connectionString: string, ssl: ConnectionOptions | false) {
    const adapter = new PrismaPg({
      connectionString,
      ssl,
      // The adapter drops UTC offsets, so times are only right when the session itself is in UTC.
      onConnect: (client) => client.query("SET TIME ZONE 'UTC'"),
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
