import { UseCase } from '../../../../../shared/application/use-case.js';
import { Word } from '../../../domain/entities/word.entity.js';

export const MAX_PAGE_SIZE = 100;

export interface ListWordsQuery {
  ownerId: string;
  /** Page size, MAX_PAGE_SIZE when omitted. */
  limit?: number;
  /** Id of the last word already received. */
  cursor?: string;
}

export const LIST_WORDS_USE_CASE = Symbol('LIST_WORDS_USE_CASE');
export type ListWordsPort = UseCase<ListWordsQuery, Word[]>;
