import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { SignJWT } from 'jose';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

const SECRET = 'test-secret-at-least-32-characters-long!!';
const body = { referenceText: 'hello', audioBase64: Buffer.from('abc').toString('base64') };

function token(opts: { sub?: string; secret?: string; aud?: string; expiresIn?: string } = {}) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(opts.sub ?? 'user-1')
    .setAudience(opts.aud ?? 'authenticated')
    .setExpirationTime(opts.expiresIn ?? '5m')
    .sign(new TextEncoder().encode(opts.secret ?? SECRET));
}

async function createApp(env: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

const KEYS = [
  'SUPABASE_JWT_SECRET',
  'SUPABASE_URL',
  'AUTH_DISABLED',
  'RATE_LIMIT_MAX',
  'SPEECH_ASSESSMENT_PROVIDER',
  'AZURE_SPEECH_KEY',
  'AZURE_SPEECH_REGION',
];

describe('Auth + rate limit on /assessments/pronunciation (e2e)', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
    for (const k of KEYS) delete process.env[k];
  });

  it('is open when no auth is configured (dev/fake provider)', async () => {
    app = await createApp({});
    await request(app.getHttpServer()).post('/assessments/pronunciation').send(body).expect(201);
  });

  describe('with auth configured', () => {
    beforeEach(async () => {
      app = await createApp({ SUPABASE_JWT_SECRET: SECRET, RATE_LIMIT_MAX: '2' });
    });

    it('rejects a missing token with 401', async () => {
      await request(app!.getHttpServer()).post('/assessments/pronunciation').send(body).expect(401);
    });

    it.each([
      ['a token signed with the wrong secret', () => token({ secret: 'x'.repeat(40) })],
      ['a token for the wrong audience', () => token({ aud: 'anon' })],
      ['an expired token', () => token({ expiresIn: '-1m' })],
    ])('rejects %s', async (_name, make) => {
      await request(app!.getHttpServer())
        .post('/assessments/pronunciation')
        .set('Authorization', `Bearer ${await make()}`)
        .send(body)
        .expect(401);
    });

    it('accepts a valid token', async () => {
      await request(app!.getHttpServer())
        .post('/assessments/pronunciation')
        .set('Authorization', `Bearer ${await token()}`)
        .send(body)
        .expect(201);
    });

    it('rate-limits per user with 429 and Retry-After, without affecting other users', async () => {
      const call = async (sub: string, status: number) =>
        request(app!.getHttpServer())
          .post('/assessments/pronunciation')
          .set('Authorization', `Bearer ${await token({ sub })}`)
          .send(body)
          .expect(status);

      await call('alice', 201);
      await call('alice', 201);
      const limited = await call('alice', 429);
      expect(limited.headers['retry-after']).toBeDefined();
      await call('bob', 201);
    });

    it('does not guard other endpoints', async () => {
      await request(app!.getHttpServer()).get('/health').expect(200);
    });
  });

  it('refuses to start with the azure provider and no auth configured', async () => {
    await expect(
      createApp({ SPEECH_ASSESSMENT_PROVIDER: 'azure', AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'southeastasia' }),
    ).rejects.toThrow(/requires SUPABASE_JWT_SECRET or SUPABASE_URL/);
  });

  it('allows azure without auth only with AUTH_DISABLED=true', async () => {
    app = await createApp({
      SPEECH_ASSESSMENT_PROVIDER: 'azure',
      AZURE_SPEECH_KEY: 'k',
      AZURE_SPEECH_REGION: 'southeastasia',
      AUTH_DISABLED: 'true',
    });
    await request(app.getHttpServer()).get('/health').expect(200);
  });
});
