import { Word } from '../../domain/entities/word.entity.js';
import type { WordRepositoryPort } from '../../application/ports/out/word.repository.port.js';
import type { PrismaService } from '../../../../shared/infrastructure/persistence/prisma.service.js';

export class PrismaWordRepository implements WordRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async save(word: Word): Promise<void> {
    const data = { term: word.term, meaning: word.meaning, ownerId: word.ownerId };
    await this.prisma.client.word.upsert({
      where: { id: word.id },
      create: { id: word.id, ...data, createdAt: word.createdAt },
      update: data,
    });
  }

  async findByOwner(ownerId: string): Promise<Word[]> {
    const rows = await this.prisma.client.word.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) =>
      Word.restore(r.id, {
        term: r.term,
        meaning: r.meaning,
        ownerId: r.ownerId,
        createdAt: r.createdAt,
      }),
    );
  }
}
