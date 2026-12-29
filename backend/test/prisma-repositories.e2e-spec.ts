import { PrismaService } from '../src/shared/infrastructure/persistence/prisma.service.js';
import { PrismaWordRepository } from '../src/modules/vocabulary/infrastructure/persistence/prisma-word.repository.js';
import { PrismaAssessmentRepository } from '../src/modules/assessment/infrastructure/persistence/prisma-assessment.repository.js';
import { PrismaAssessmentQuota } from '../src/modules/assessment/infrastructure/persistence/prisma-assessment-quota.js';
import { DuplicateWordError } from '../src/modules/vocabulary/domain/errors/duplicate-word.error.js';
import { Word } from '../src/modules/vocabulary/domain/entities/word.entity.js';
import { PronunciationAssessment } from '../src/modules/assessment/domain/entities/pronunciation-assessment.entity.js';
import { Score } from '../src/modules/assessment/domain/value-objects/score.vo.js';

// Runs only against a real, migrated Postgres: TEST_DATABASE_URL=postgresql://... npm run test:e2e
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('Prisma repositories (real Postgres)', () => {
  let prisma: PrismaService;
  const wordIds: string[] = [];
  const assessmentIds: string[] = [];

  beforeAll(() => {
    prisma = new PrismaService(url!, false);
  });

  afterAll(async () => {
    await prisma.client.word.deleteMany({ where: { id: { in: wordIds } } });
    await prisma.client.pronunciationAssessment.deleteMany({
      where: { id: { in: assessmentIds } },
    });
    await prisma.client.assessmentQuota.deleteMany({ where: { ownerId: { in: ['zz-owner', 'zz-other'] } } });
    await prisma.onModuleDestroy();
  });

  it('health ping works', async () => {
    await expect(prisma.ping()).resolves.toBeUndefined();
  });

  it('saves and lists words', async () => {
    const repo = new PrismaWordRepository(prisma);
    const word = Word.create({ term: 'ZZ-test', meaning: 'thử', ownerId: 'zz-owner' });
    wordIds.push(word.id);
    await repo.save(word);
    await repo.save(word); // upsert is idempotent
    const found = (await repo.findPage('zz-owner', 100)).filter((w) => w.id === word.id);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ term: 'ZZ-test', meaning: 'thử', ownerId: 'zz-owner' })
    expect(await repo.findPage('someone-else', 100)).toEqual([]);

    expect(await repo.findOwned(word.id, 'someone-else')).toBeNull();
    expect((await repo.findDue('zz-owner', new Date(), 100)).map((w) => w.id)).toContain(word.id);
    await repo.save((await repo.findOwned(word.id, 'zz-owner'))!.review(true, new Date()));
    expect((await repo.findOwned(word.id, 'zz-owner'))?.box).toBe(1);
    expect((await repo.findDue('zz-owner', new Date(), 100)).map((w) => w.id)).not.toContain(word.id);
  });

  it('round-trips an assessment', async () => {
    const repo = new PrismaAssessmentRepository(prisma);
    const a = PronunciationAssessment.create({
      ownerId: 'zz-owner',
      referenceText: 'ZZ hello',
      locale: 'en-US',
      scores: { accuracy: Score.of(80), fluency: Score.of(70), completeness: Score.of(90) },
      words: [{ word: 'hello', score: Score.of(75), phonemes: [{ phoneme: 'h', score: Score.of(60) }] }],
    });
    assessmentIds.push(a.id);
    await repo.save(a);
    const back = await repo.findById(a.id);
    expect(back?.ownerId).toBe('zz-owner');
    expect(back?.overall.value).toBe(a.overall.value);
    expect(back?.words[0].phonemes[0]).toMatchObject({ phoneme: 'h' });
    expect(back?.words[0].phonemes[0].score.value).toBe(60);
    expect(await repo.findById('00000000-0000-4000-8000-000000000000')).toBeNull();

    expect((await repo.findLatestByOwner('zz-owner', 1)).map((x) => x.id)).toEqual([a.id]);
    expect(await repo.findLatestByOwner('someone-else', 1)).toEqual([]);

  });

  it('stores the right instant when the server is not in UTC', async () => {
    const bangkok = new URL(url!);
    bangkok.searchParams.set('options', '-c timezone=Asia/Bangkok');
    const service = new PrismaService(bangkok.href, false);
    try {
      const word = Word.create({ term: 'ZZ tz', meaning: 'ZZ', ownerId: 'zz-owner' });
      wordIds.push(word.id);
      await new PrismaWordRepository(service).save(word);
      const [row] = await prisma.client.$queryRaw<{ ms: number }[]>`
        SELECT extract(epoch FROM created_at)::float8 * 1000 AS ms FROM words WHERE id = ${word.id}::uuid`;
      expect(Math.round(row.ms)).toBe(word.createdAt.getTime());
    } finally {
      await service.onModuleDestroy();
    }
  });

  it('refuses duplicate words and pages newest first', async () => {
    const repo = new PrismaWordRepository(prisma);
    const add = async (term: string, ownerId = 'zz-pages') => {
      const word = Word.create({ term, meaning: 'ZZ', ownerId });
      wordIds.push(word.id);
      await repo.save(word);
      await new Promise((r) => setTimeout(r, 2)); // distinct createdAt
      return word;
    };
    const [a, b, c] = [await add('a'), await add('b'), await add('c')];
    await expect(add('A')).rejects.toBeInstanceOf(DuplicateWordError);
    await add('a', 'zz-other');

    const ids = async (...page: [number, string?]) =>
      (await repo.findPage('zz-pages', ...page)).map((w) => w.id);
    expect(await ids(2)).toEqual([c.id, b.id]);
    expect(await ids(2, b.id)).toEqual([a.id]);
    expect(await ids(2, a.id)).toEqual([]);
  });

  it('holds the daily limit under parallel requests and forgets calls outside the window', async () => {
    const quota = new PrismaAssessmentQuota(prisma);
    const now = new Date();
    const since = new Date(now.getTime() - 1000);
    const results = await Promise.all(
      Array.from({ length: 50 }, () => quota.tryConsume('zz-owner', 3, since, now)),
    );
    expect(results.filter(Boolean)).toHaveLength(3);
    expect(await quota.tryConsume('zz-other', 3, since, now)).toBe(true);

    const later = new Date(now.getTime() + 5000);
    expect(await quota.tryConsume('zz-owner', 3, now, later)).toBe(true);
    const row = await prisma.client.assessmentQuota.findUnique({ where: { ownerId: 'zz-owner' } });
    expect(row?.calls).toEqual([later]);
  }, 20_000); // opening the whole connection pool is slow on a busy machine

  // Supabase exposes the public schema through its Data API: a table without RLS is world-readable.
  it('has row level security on every public table', async () => {
    const open = await prisma.client.$queryRaw`
      SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity`;
    expect(open).toEqual([]);
  });
});
