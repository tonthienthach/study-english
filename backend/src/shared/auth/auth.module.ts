import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { nonNegativeNumber } from '../config/non-negative-number.js';
import { AuthGuard } from './auth.guard.js';
import { AUTH_VERIFIER, SupabaseJwtVerifier, type TokenVerifier } from './jwt-verifier.js';
import { UserThrottlerGuard } from './user-throttler.guard.js';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            ttl: nonNegativeNumber(config, 'RATE_LIMIT_WINDOW_SECONDS', 60) * 1000,
            limit: nonNegativeNumber(config, 'RATE_LIMIT_MAX', 10),
          },
        ],
      }),
    }),
  ],
  providers: [
    {
      provide: AUTH_VERIFIER,
      useFactory: (config: ConfigService): TokenVerifier | null => {
        const jwtSecret = config.get<string>('SUPABASE_JWT_SECRET');
        const supabaseUrl = config.get<string>('SUPABASE_URL');
        if (jwtSecret || supabaseUrl) return new SupabaseJwtVerifier({ jwtSecret, supabaseUrl });
        // The paid speech engine must never be exposed anonymously by accident.
        if (
          config.get('SPEECH_ASSESSMENT_PROVIDER') === 'azure' &&
          config.get('AUTH_DISABLED') !== 'true'
        ) {
          throw new Error(
            'SPEECH_ASSESSMENT_PROVIDER=azure requires SUPABASE_JWT_SECRET or SUPABASE_URL (or AUTH_DISABLED=true to opt out)',
          );
        }
        return null;
      },
      inject: [ConfigService],
    },
    AuthGuard,
    UserThrottlerGuard,
  ],
  exports: [AUTH_VERIFIER, AuthGuard, UserThrottlerGuard],
})
export class AuthModule {}
