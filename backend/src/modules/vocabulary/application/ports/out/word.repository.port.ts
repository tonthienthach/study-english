import type { Word } from '../../../domain/entities/word.entity.js';

export const WORD_REPOSITORY = Symbol('WORD_REPOSITORY');

export interface WordRepositoryPort {
  /** Throws DuplicateWordError when a new word has the same dedupeKey as another of its owner. */
  save(word: Word): Promise<void>;
  /** Newest first. `cursor` is the id of the last word of the previous page. */
  findPage(ownerId: string, limit: number, cursor?: string): Promise<Word[]>;
  /** Null when the word does not exist or belongs to someone else. */
  findOwned(id: string, ownerId: string): Promise<Word | null>;
  /** Words whose review is due, longest overdue first. */
  findDue(ownerId: string, now: Date, limit: number): Promise<Word[]>;
}
