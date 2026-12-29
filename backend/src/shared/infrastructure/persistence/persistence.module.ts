import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { databaseTls } from './database-tls.js';
import { PRISMA, PrismaService } from './prisma.service.js';

/**
 * Provides PrismaService when DATABASE_URL is set, otherwise `null`.
 * Modules then fall back to their in-memory adapters (tests, quick local runs).
 */
@Global()
@Module({
  providers: [
    {
      provide: PRISMA,
      useFactory: (config: ConfigService): PrismaService | null => {
        const url = config.get<string>('DATABASE_URL');
        if (!url) return null;
        return new PrismaService(url, databaseTls(url, config.get<string>('DATABASE_SSL')));
      },
      inject: [ConfigService],
    },
  ],
  exports: [PRISMA],
})
export class PersistenceModule {}
