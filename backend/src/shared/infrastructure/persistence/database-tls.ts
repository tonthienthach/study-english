import { rootCertificates, type ConnectionOptions } from 'node:tls';
import { SUPABASE_ROOT_CA } from './supabase-ca.js';

/**
 * TLS settings for Postgres. By default the server certificate is verified against the public CAs
 * (Neon) plus Supabase's own root; local databases use no TLS.
 * DATABASE_SSL overrides: "false" = no TLS, "no-verify" = encrypt without checking who answers.
 */
export function databaseTls(url: string, setting?: string): ConnectionOptions | false {
  switch (setting?.trim().toLowerCase() || undefined) {
    case 'false':
      return false;
    case 'no-verify':
      return { rejectUnauthorized: false };
    case undefined:
      return isLocalDatabase(url) ? false : verified();
    case 'true':
      return verified();
    default:
      throw new Error(`DATABASE_SSL must be true, false or no-verify, got "${setting}"`);
  }
}

const verified = (): ConnectionOptions => ({
  rejectUnauthorized: true,
  ca: [...rootCertificates, SUPABASE_ROOT_CA],
});

function isLocalDatabase(url: string): boolean {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}
