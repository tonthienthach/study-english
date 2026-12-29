import type { UseCase } from '../../../../../shared/application/use-case.js';
import type { Word } from '../../../domain/entities/word.entity.js';

export interface ListDueWordsQuery {
  ownerId: string;
}

export const LIST_DUE_WORDS_USE_CASE = Symbol('LIST_DUE_WORDS_USE_CASE');
export type ListDueWordsPort = UseCase<ListDueWordsQuery, Word[]>;
