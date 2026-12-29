import type { PronunciationAssessment } from '../../domain/entities/pronunciation-assessment.entity.js';
import type {
  ListAssessmentsPort,
  ListAssessmentsQuery,
} from '../ports/in/list-assessments.port.js';
import type { AssessmentRepositoryPort } from '../ports/out/assessment.repository.port.js';

export const HISTORY_SIZE = 50;

/** The owner's latest assessments, newest first. */
export class ListAssessmentsUseCase implements ListAssessmentsPort {
  constructor(private readonly assessments: AssessmentRepositoryPort) {}

  execute(query: ListAssessmentsQuery): Promise<PronunciationAssessment[]> {
    return this.assessments.findLatestByOwner(query.ownerId, HISTORY_SIZE);
  }
}
