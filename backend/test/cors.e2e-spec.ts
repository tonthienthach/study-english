import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

async function createApp(corsOrigin: string | undefined) {
  if (corsOrigin === undefined) delete process.env.CORS_ORIGIN;
  else process.env.CORS_ORIGIN = corsOrigin;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

describe('CORS (e2e)', () => {
  let app: INestApplication;

  afterEach(async () => {
    await app.close();
    delete process.env.CORS_ORIGIN;
  });

  it('allows a configured origin', async () => {
    app = await createApp('https://app.example.com, https://other.example.com');

    const res = await request(app.getHttpServer())
      .options('/words')
      .set('Origin', 'https://app.example.com')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);

    expect(res.headers['access-control-allow-origin']).toBe('https://app.example.com');
  });

  it('lets the browser read Retry-After', async () => {
    app = await createApp('https://app.example.com');
    const res = await request(app.getHttpServer()).get('/').set('Origin', 'https://app.example.com');
    expect(res.headers['access-control-expose-headers']).toBe('Retry-After');
  });

  it('does not allow an unlisted origin', async () => {
    app = await createApp('https://app.example.com');

    const res = await request(app.getHttpServer())
      .options('/words')
      .set('Origin', 'https://evil.example.com')
      .set('Access-Control-Request-Method', 'POST');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sends no CORS headers when CORS_ORIGIN is unset', async () => {
    app = await createApp(undefined);

    const res = await request(app.getHttpServer())
      .get('/')
      .set('Origin', 'https://app.example.com');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
