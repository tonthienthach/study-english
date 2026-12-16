import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  isLocalDatabase,
  PRISMA,
  PrismaService,
} from './prisma.service.js';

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
        const ssl = config.get<string>('DATABASE_SSL');
        const useSsl = ssl ? ssl !== 'false' : !isLocalDatabase(url);
        return new PrismaService(url, useSsl);
      },
      inject: [ConfigService],
    },
  ],
  exports: [PRISMA],
})
export class PersistenceModule {}
