import type { UseCase } from '../../../../../shared/application/use-case.js';
import type { Word } from '../../../domain/entities/word.entity.js';

export interface ReviewWordCommand {
  id: string;
  ownerId: string;
  remembered: boolean;
}

export const REVIEW_WORD_USE_CASE = Symbol('REVIEW_WORD_USE_CASE');
export type ReviewWordPort = UseCase<ReviewWordCommand, Word>;
