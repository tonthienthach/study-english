import { PronunciationAssessment } from '../../domain/entities/pronunciation-assessment.entity.js';
import { Score } from '../../domain/value-objects/score.vo.js';
import { InMemoryAssessmentRepository } from '../../infrastructure/persistence/in-memory-assessment.repository.js';
import { HISTORY_SIZE, ListAssessmentsUseCase } from './list-assessments.use-case.js';

const assessment = (id: string, ownerId: string, minute: number) =>
  PronunciationAssessment.restore({
    id,
    ownerId,
    referenceText: id,
    locale: 'en-US',
    scores: { accuracy: Score.of(1), fluency: Score.of(1), completeness: Score.of(1) },
    overall: Score.of(1),
    words: [],
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, minute)),
  });

describe('ListAssessmentsUseCase', () => {
  it("returns only the owner's assessments, newest first", async () => {
    const repo = new InMemoryAssessmentRepository();
    await repo.save(assessment('old', 'alice', 1));
    await repo.save(assessment('new', 'alice', 3));
    await repo.save(assessment('other', 'bob', 2));

    const result = await new ListAssessmentsUseCase(repo).execute({ ownerId: 'alice' });

    expect(result.map((a) => a.id)).toEqual(['new', 'old']);
  });

  it('is bounded', async () => {
    const repo = new InMemoryAssessmentRepository();
    for (let i = 0; i < HISTORY_SIZE + 5; i++) await repo.save(assessment(`a${i}`, 'alice', i));

    const result = await new ListAssessmentsUseCase(repo).execute({ ownerId: 'alice' });

    expect(result).toHaveLength(HISTORY_SIZE);
    expect(result[0].id).toBe(`a${HISTORY_SIZE + 4}`);
  });
});
