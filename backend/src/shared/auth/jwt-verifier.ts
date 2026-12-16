import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export const AUTH_VERIFIER = Symbol('AUTH_VERIFIER');

export interface AuthenticatedUser {
  id: string;
}

export interface TokenVerifier {
  verify(token: string): Promise<AuthenticatedUser>;
}

/** Verifies Supabase Auth access tokens: HS256 shared secret, or asymmetric keys via JWKS. */
export class SupabaseJwtVerifier implements TokenVerifier {
  private readonly key: Uint8Array | JWTVerifyGetKey;
  private readonly algorithms: string[];
  private readonly issuer?: string;

  constructor(opts: { jwtSecret?: string; supabaseUrl?: string }) {
    const base = opts.supabaseUrl?.replace(/\/+$/, '');
    if (base) this.issuer = `${base}/auth/v1`;
    if (opts.jwtSecret) {
      this.key = new TextEncoder().encode(opts.jwtSecret);
      this.algorithms = ['HS256'];
    } else if (base) {
      this.key = createRemoteJWKSet(new URL(`${base}/auth/v1/.well-known/jwks.json`));
      this.algorithms = ['ES256', 'RS256'];
    } else {
      throw new Error('SUPABASE_JWT_SECRET or SUPABASE_URL is required to verify tokens');
    }
  }

  async verify(token: string): Promise<AuthenticatedUser> {
    const options = {
      algorithms: this.algorithms,
      audience: 'authenticated',
      issuer: this.issuer,
    };
    const { payload } =
      typeof this.key === 'function'
        ? await jwtVerify(token, this.key, options)
        : await jwtVerify(token, this.key, options);
    if (!payload.sub) throw new Error('token has no subject');
    return { id: payload.sub };
  }
}
