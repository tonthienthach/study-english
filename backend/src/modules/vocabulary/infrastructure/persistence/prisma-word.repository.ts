import { Word } from '../../domain/entities/word.entity.js';
import { DuplicateWordError } from '../../domain/errors/duplicate-word.error.js';
import type { WordRepositoryPort } from '../../application/ports/out/word.repository.port.js';
import { Prisma, type Word as WordRow } from '../../../../generated/prisma/client.js';
import type { PrismaService } from '../../../../shared/infrastructure/persistence/prisma.service.js';

const toEntity = (row: WordRow): Word => Word.restore(row.id, row);
const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

export class PrismaWordRepository implements WordRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async save(word: Word): Promise<void> {
    const data = {
      term: word.term,
      meaning: word.meaning,
      ownerId: word.ownerId,
      box: word.box,
      dueAt: word.dueAt,
    };
    try {
      await this.prisma.client.word.upsert({
        where: { id: word.id },
        create: {
          id: word.id,
          ...data,
          // Only on create: duplicates older than this rule have no key and must stay reviewable.
          dedupeKey: word.dedupeKey,
          createdAt: word.createdAt,
        },
        update: data,
      });
    } catch (e) {
      throw isUniqueViolation(e) ? new DuplicateWordError() : e;
    }
  }

  async findPage(ownerId: string, limit: number, cursor?: string): Promise<Word[]> {
    const rows = await this.prisma.client.word.findMany({
      where: { ownerId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    return rows.map(toEntity);
  }

  async findOwned(id: string, ownerId: string): Promise<Word | null> {
    const row = await this.prisma.client.word.findFirst({ where: { id, ownerId } });
    return row && toEntity(row);
  }

  async findDue(ownerId: string, now: Date, limit: number): Promise<Word[]> {
    const rows = await this.prisma.client.word.findMany({
      where: { ownerId, dueAt: { lte: now } },
      orderBy: { dueAt: 'asc' },
      take: limit,
    });
    return rows.map(toEntity);
  }
}
