import type { Word } from '../../domain/entities/word.entity.js';
import { WordNotFoundError } from '../../domain/errors/word-not-found.error.js';
import type { ReviewWordCommand, ReviewWordPort } from '../ports/in/review-word.port.js';
import type { WordRepositoryPort } from '../ports/out/word.repository.port.js';

export class ReviewWordUseCase implements ReviewWordPort {
  constructor(private readonly words: WordRepositoryPort) {}

  async execute(command: ReviewWordCommand): Promise<Word> {
    const word = await this.words.findOwned(command.id, command.ownerId);
    if (!word) throw new WordNotFoundError();
    const reviewed = word.review(command.remembered, new Date());
    if (reviewed !== word) await this.words.save(reviewed);
    return reviewed;
  }
}
