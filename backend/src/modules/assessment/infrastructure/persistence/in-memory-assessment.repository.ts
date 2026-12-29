import type { PronunciationAssessment } from '../../domain/entities/pronunciation-assessment.entity.js';
import type { AssessmentRepositoryPort } from '../../application/ports/out/assessment.repository.port.js';

export class InMemoryAssessmentRepository implements AssessmentRepositoryPort {
  private readonly store = new Map<string, PronunciationAssessment>();

  async save(assessment: PronunciationAssessment): Promise<void> {
    this.store.set(assessment.id, assessment);
  }

  async findById(id: string): Promise<PronunciationAssessment | null> {
    return this.store.get(id) ?? null;
  }

  async findLatestByOwner(ownerId: string, limit: number): Promise<PronunciationAssessment[]> {
    return [...this.store.values()]
      .filter((a) => a.ownerId === ownerId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }
}
