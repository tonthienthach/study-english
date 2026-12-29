import { Word } from '../../domain/entities/word.entity.js';
import { ListWordsPort, ListWordsQuery, MAX_PAGE_SIZE } from '../ports/in/list-words.port.js';
import { WordRepositoryPort } from '../ports/out/word.repository.port.js';

export class ListWordsUseCase implements ListWordsPort {
  constructor(private readonly words: WordRepositoryPort) {}

  execute(query: ListWordsQuery): Promise<Word[]> {
    return this.words.findPage(query.ownerId, query.limit ?? MAX_PAGE_SIZE, query.cursor);
  }
}
