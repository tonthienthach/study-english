import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { SignJWT } from 'jose';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

const SECRET = 'test-secret-at-least-32-characters-long!!';
const token = (sub: string) =>
  new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setAudience('authenticated')
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(SECRET));

describe('/words auth and ownership (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = SECRET;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    delete process.env.SUPABASE_JWT_SECRET;
  });

  const as = async (sub: string) => `Bearer ${await token(sub)}`;

  it('requires a token for POST and GET', async () => {
    await request(app.getHttpServer()).post('/words').send({ term: 'a', meaning: 'b' }).expect(401);
    await request(app.getHttpServer()).get('/words').expect(401);
  });

  it('lists only the caller\'s own words and hides ownerId', async () => {
    const http = app.getHttpServer();
    await request(http).post('/words').set('Authorization', await as('alice'))
      .send({ term: 'apple', meaning: 'táo' }).expect(201);
    await request(http).post('/words').set('Authorization', await as('bob'))
      .send({ term: 'pear', meaning: 'lê' }).expect(201);

    const res = await request(http).get('/words').set('Authorization', await as('alice')).expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ term: 'apple', meaning: 'táo' });
    expect(res.body[0].ownerId).toBeUndefined();
  });
});
