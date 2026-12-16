import { PrismaService } from '../src/shared/infrastructure/persistence/prisma.service.js';
import { PrismaWordRepository } from '../src/modules/vocabulary/infrastructure/persistence/prisma-word.repository.js';
import { PrismaAssessmentRepository } from '../src/modules/assessment/infrastructure/persistence/prisma-assessment.repository.js';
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
    const found = (await repo.findByOwner('zz-owner')).filter((w) => w.id === word.id);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ term: 'ZZ-test', meaning: 'thử', ownerId: 'zz-owner' })
    expect(await repo.findByOwner('someone-else')).toEqual([]);
  });

  it('round-trips an assessment', async () => {
    const repo = new PrismaAssessmentRepository(prisma);
    const a = PronunciationAssessment.create({
      referenceText: 'ZZ hello',
      locale: 'en-US',
      scores: { accuracy: Score.of(80), fluency: Score.of(70), completeness: Score.of(90) },
      words: [{ word: 'hello', score: Score.of(75), phonemes: [{ phoneme: 'h', score: Score.of(60) }] }],
    });
    assessmentIds.push(a.id);
    await repo.save(a);
    const back = await repo.findById(a.id);
    expect(back?.overall.value).toBe(a.overall.value);
    expect(back?.words[0].phonemes[0]).toMatchObject({ phoneme: 'h' });
    expect(back?.words[0].phonemes[0].score.value).toBe(60);
    expect(await repo.findById('00000000-0000-4000-8000-000000000000')).toBeNull();
  });
});
