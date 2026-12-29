import type { Word } from '../../domain/entities/word.entity.js';
import { DuplicateWordError } from '../../domain/errors/duplicate-word.error.js';
import type { WordRepositoryPort } from '../../application/ports/out/word.repository.port.js';

/** Used when DATABASE_URL is not set (tests, quick local runs). */
export class InMemoryWordRepository implements WordRepositoryPort {
  private readonly store = new Map<string, Word>();

  async save(word: Word): Promise<void> {
    const isNew = !this.store.has(word.id);
    if (isNew && this.ownedBy(word.ownerId).some((w) => w.dedupeKey === word.dedupeKey)) {
      throw new DuplicateWordError();
    }
    this.store.set(word.id, word);
  }

  async findPage(ownerId: string, limit: number, cursor?: string): Promise<Word[]> {
    // Reversed first, so words saved within the same millisecond stay newest first.
    const words = this.ownedBy(ownerId)
      .reverse()
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    if (!cursor) return words.slice(0, limit);
    const at = words.findIndex((w) => w.id === cursor);
    return at < 0 ? [] : words.slice(at + 1, at + 1 + limit);
  }

  async findOwned(id: string, ownerId: string): Promise<Word | null> {
    const word = this.store.get(id);
    return word?.ownerId === ownerId ? word : null;
  }

  async findDue(ownerId: string, now: Date, limit: number): Promise<Word[]> {
    return this.ownedBy(ownerId)
      .filter((w) => w.isDue(now))
      .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
      .slice(0, limit);
  }

  private ownedBy(ownerId: string): Word[] {
    return [...this.store.values()].filter((w) => w.ownerId === ownerId);
  }
}
