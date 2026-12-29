import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

const PATH = '/assessments/pronunciation';
const audioBase64 = Buffer.from('fake-wav').toString('base64');

describe('Assessment errors over HTTP (e2e)', () => {
  let app: INestApplication;
  let env: Record<string, string> = {};

  async function start(vars: Record<string, string>) {
    env = vars;
    Object.assign(process.env, vars);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    return (body: object = {}) =>
      request(app.getHttpServer()).post(PATH).send({ referenceText: 'hello', audioBase64, ...body });
  }

  afterEach(async () => {
    await app.close();
    for (const key of Object.keys(env)) delete process.env[key];
    vi.unstubAllGlobals();
  });

  describe('with the Azure engine', () => {
    const azure = {
      SPEECH_ASSESSMENT_PROVIDER: 'azure',
      AZURE_SPEECH_KEY: 'secret-key',
      AZURE_SPEECH_REGION: 'eastus',
      AUTH_DISABLED: 'true',
    };
    const azureAnswers = (body: unknown, status = 200) =>
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({ ok: status < 300, status, json: async () => body }),
      );

    it('returns the scores Azure gave', async () => {
      const post = await start(azure);
      azureAnswers({
        RecognitionStatus: 'Success',
        NBest: [
          {
            AccuracyScore: 90,
            FluencyScore: 80,
            CompletenessScore: 100,
            Words: [{ Word: 'hello', AccuracyScore: 90 }],
          },
        ],
      });
      const res = await post().expect(201);
      expect(res.body).toMatchObject({ overall: 90, accuracy: 90, fluency: 80, completeness: 100 });
    });

    it('maps silence to 422', async () => {
      const post = await start(azure);
      azureAnswers({ RecognitionStatus: 'InitialSilenceTimeout' });
      const res = await post().expect(422);
      expect(res.body.code).toBe('NO_SPEECH');
    });

    it('maps an exhausted quota to 503 without leaking the reason', async () => {
      const post = await start(azure);
      azureAnswers({}, 429);
      const res = await post().expect(503);
      expect(res.body).toEqual({
        statusCode: 503,
        code: 'ASSESSMENT_UNAVAILABLE',
        message: 'Pronunciation assessment is temporarily unavailable',
      });
    });

    it('maps out-of-range scores to 502', async () => {
      const post = await start(azure);
      azureAnswers({
        RecognitionStatus: 'Success',
        NBest: [{ AccuracyScore: 900, FluencyScore: 80, CompletenessScore: 100 }],
      });
      await post().expect(502);
    });
  });

  it('maps undecodable audio to 422', async () => {
    // node rejects ffmpeg's flags and exits non-zero, as ffmpeg does on garbage.
    const post = await start({ AUDIO_CONVERTER: 'ffmpeg', FFMPEG_PATH: process.execPath });
    const res = await post().expect(422);
    expect(res.body.code).toBe('UNDECODABLE_AUDIO');
  });

  it('maps a missing ffmpeg binary to 503', async () => {
    const post = await start({ AUDIO_CONVERTER: 'ffmpeg', FFMPEG_PATH: '/no/such/ffmpeg' });
    await post().expect(503);
  });

  it('rejects a recording longer than 30 seconds with 413', async () => {
    const post = await start({ AUDIO_CONVERTER: 'none' });
    const wav = Buffer.alloc(44 + 31 * 32_000);
    wav.write('RIFF', 0, 'latin1');
    wav.write('WAVEfmt ', 8, 'latin1');
    wav.writeUInt32LE(16, 16);
    wav.writeUInt32LE(32_000, 28);
    wav.write('data', 36, 'latin1');
    wav.writeUInt32LE(31 * 32_000, 40);
    const res = await post({ audioBase64: wav.toString('base64') }).expect(413);
    expect(res.body.code).toBe('AUDIO_TOO_LONG');
  });

  it('stops at the daily limit with a code that differs from the rate limit', async () => {
    const post = await start({ ASSESSMENT_DAILY_LIMIT: '1' });
    await post().expect(201);
    const res = await post().expect(429);
    expect(res.body.code).toBe('DAILY_QUOTA_EXCEEDED');
  });

  it('uses the default rate limit when the variable is blank', async () => {
    const post = await start({ RATE_LIMIT_MAX: '' });
    await post().expect(201);
  });

  it.each([
    ['blank text', { referenceText: '   ' }],
    ['text over 500 characters', { referenceText: 'a'.repeat(501) }],
    ['text with a NUL', { referenceText: 'a\u0000b' }],
    ['a malformed locale', { locale: '???' }],
    ['a non-audio type', { mimeType: 'text/html' }],
  ])('rejects %s with 400', async (_name, body) => {
    const post = await start({});
    await post(body).expect(400);
  });
});
