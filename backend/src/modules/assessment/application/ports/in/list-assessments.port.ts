import type { UseCase } from '../../../../../shared/application/use-case.js';
import type { PronunciationAssessment } from '../../../domain/entities/pronunciation-assessment.entity.js';

export interface ListAssessmentsQuery {
  ownerId: string;
}

export const LIST_ASSESSMENTS_USE_CASE = Symbol('LIST_ASSESSMENTS_USE_CASE');
export type ListAssessmentsPort = UseCase<ListAssessmentsQuery, PronunciationAssessment[]>;
