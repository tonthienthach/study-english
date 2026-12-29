import type { Word } from '../../domain/entities/word.entity.js';
import type { ListDueWordsPort, ListDueWordsQuery } from '../ports/in/list-due-words.port.js';
import type { WordRepositoryPort } from '../ports/out/word.repository.port.js';

/** One review session. */
export const REVIEW_SESSION_SIZE = 20;

export class ListDueWordsUseCase implements ListDueWordsPort {
  constructor(private readonly words: WordRepositoryPort) {}

  execute(query: ListDueWordsQuery): Promise<Word[]> {
    return this.words.findDue(query.ownerId, new Date(), REVIEW_SESSION_SIZE);
  }
}
