import { UseCase } from '../../../../../shared/application/use-case.js';
import { Word } from '../../../domain/entities/word.entity.js';

export interface ListWordsQuery {
  ownerId: string;
}

export const LIST_WORDS_USE_CASE = Symbol('LIST_WORDS_USE_CASE');
export type ListWordsPort = UseCase<ListWordsQuery, Word[]>;
