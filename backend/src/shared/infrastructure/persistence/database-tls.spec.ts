import { X509Certificate } from 'node:crypto';
import { databaseTls } from './database-tls.js';
import { SUPABASE_ROOT_CA } from './supabase-ca.js';

const remote = 'postgresql://u:p@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres';

describe('databaseTls', () => {
  it.each([undefined, '', 'true'])('verifies a remote server when DATABASE_SSL is %j', (setting) => {
    const tls = databaseTls(remote, setting);
    expect(tls).toMatchObject({ rejectUnauthorized: true });
    expect((tls as { ca: string[] }).ca).toContain(SUPABASE_ROOT_CA);
    expect((tls as { ca: string[] }).ca.length).toBeGreaterThan(50); // public CAs, for Neon
  });

  it.each(['localhost', '127.0.0.1', '[::1]'])('uses no TLS for %s', (host) => {
    expect(databaseTls(`postgresql://u@${host}:5432/db`)).toBe(false);
  });

  it('can be turned off or relaxed only explicitly', () => {
    expect(databaseTls(remote, 'false')).toBe(false);
    expect(databaseTls(remote, 'no-verify')).toEqual({ rejectUnauthorized: false });
    expect(() => databaseTls(remote, 'maybe')).toThrow(/DATABASE_SSL/);
  });

  it('ships a Supabase root that is still valid for at least 90 days', () => {
    const ca = new X509Certificate(SUPABASE_ROOT_CA);
    expect(ca.subject).toContain('CN=Supabase Root 2021 CA');
    expect(new Date(ca.validTo).getTime()).toBeGreaterThan(Date.now() + 90 * 24 * 60 * 60 * 1000);
  });
});
