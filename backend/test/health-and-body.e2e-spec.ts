import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

describe('Health and body limit (e2e)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    delete process.env.BODY_LIMIT;
  });

  it('GET /health is a pure liveness check', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /health/ready reports no database when none is configured', async () => {
    const res = await request(app.getHttpServer()).get('/health/ready').expect(200);
    expect(res.body).toEqual({ status: 'ok', database: 'not-configured' });
  });

  it('accepts a JSON body larger than the Express 100 kb default', async () => {
    const audioBase64 = Buffer.alloc(400 * 1024, 1).toString('base64'); // ~533 kb
    await request(app.getHttpServer())
      .post('/assessments/pronunciation')
      .send({ referenceText: 'hello', audioBase64 })
      .expect(201);
  });

  it('rejects a body over the configured limit with 413', async () => {
    const audioBase64 = Buffer.alloc(11 * 1024 * 1024, 1).toString('base64');
    await request(app.getHttpServer())
      .post('/assessments/pronunciation')
      .send({ referenceText: 'hello', audioBase64 })
      .expect(413);
  });
});
