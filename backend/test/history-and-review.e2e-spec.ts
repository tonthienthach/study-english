import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { SignJWT } from 'jose';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

const SECRET = 'test-secret-at-least-32-characters-long!!';
const bearer = async (sub: string) =>
  `Bearer ${await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setAudience('authenticated')
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(SECRET))}`;

describe('Assessment history and word review (e2e)', () => {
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

  const as = async (user: string, method: 'get' | 'post', path: string) =>
    request(app.getHttpServer())[method](path).set('Authorization', await bearer(user));
  const send = async (user: string, path: string, body: object) =>
    request(app.getHttpServer()).post(path).set('Authorization', await bearer(user)).send(body);

  it('GET /assessments requires a token and shows only my results, newest first', async () => {
    await request(app.getHttpServer()).get('/assessments').expect(401);
    const audioBase64 = Buffer.from('abc').toString('base64');
    for (const [user, referenceText] of [['alice', 'one'], ['bob', 'two'], ['alice', 'three']]) {
      expect((await send(user, '/assessments/pronunciation', { referenceText, audioBase64 })).status).toBe(201);
      await new Promise((r) => setTimeout(r, 5)); // distinct createdAt
    }

    const res = await as('alice', 'get', '/assessments');

    expect(res.status).toBe(200);
    expect(res.body.map((a: { referenceText: string }) => a.referenceText)).toEqual(['three', 'one']);
    expect(res.body[0]).toMatchObject({ overall: 85, words: [{ word: 'three', score: 80 }] });
    expect(res.body[0].ownerId).toBeUndefined();
  });

  it('reviews a due word once and hides it until the next date', async () => {
    const { body: word } = await send('alice', '/words', { term: 'apple', meaning: 'táo' });
    expect((await as('alice', 'get', '/words/due')).body).toHaveLength(1);

    const res = await send('alice', `/words/${word.id}/review`, { remembered: true });
    expect(res.status).toBe(200);
    expect(res.body.box).toBe(1);
    expect((await as('alice', 'get', '/words/due')).body).toEqual([]);

    // Double click: not due any more, so the box does not advance again.
    expect((await send('alice', `/words/${word.id}/review`, { remembered: true })).body.box).toBe(1);
  });

  it('answers 404 for a word of another user, 400 for bad input, 401 without a token', async () => {
    const { body: word } = await send('alice', '/words', { term: 'pear', meaning: 'lê' });
    const path = `/words/${word.id}/review`;
    expect((await send('bob', path, { remembered: true })).status).toBe(404);
    expect((await send('alice', path, { remembered: 'yes' })).status).toBe(400);
    expect((await send('alice', '/words/not-a-uuid/review', { remembered: true })).status).toBe(400);
    await request(app.getHttpServer()).post(path).send({ remembered: true }).expect(401);
    await request(app.getHttpServer()).get('/words/due').expect(401);
  });

  it('refuses a duplicate with 409 and pages through the list', async () => {
    for (const term of ['one', 'two', 'three']) await send('carol', '/words', { term, meaning: 'số' });
    const duplicate = await send('carol', '/words', { term: 'ONE', meaning: 'Số' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('DUPLICATE_WORD');

    const first = (await as('carol', 'get', '/words?limit=2')).body;
    expect(first.map((w: { term: string }) => w.term)).toEqual(['three', 'two']);
    const rest = (await as('carol', 'get', `/words?limit=2&cursor=${first[1].id}`)).body;
    expect(rest.map((w: { term: string }) => w.term)).toEqual(['one']);
  });

  it.each(['limit=0', 'limit=101', 'limit=x', 'cursor=x'])('rejects /words?%s with 400', async (q) => {
    expect((await as('carol', 'get', `/words?${q}`)).status).toBe(400);
  });

  it.each([
    { term: 'a'.repeat(101), meaning: 'x' },
    { term: 'a', meaning: 'x'.repeat(501) },
    { term: 'a\u0000b', meaning: 'x' },
  ])('rejects oversized or unstorable words with 400', async (body) => {
    expect((await send('alice', '/words', body)).status).toBe(400);
  });
});
