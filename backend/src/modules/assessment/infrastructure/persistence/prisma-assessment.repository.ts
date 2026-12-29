import { PronunciationAssessment } from '../../domain/entities/pronunciation-assessment.entity.js';
import type { WordResult } from '../../domain/entities/pronunciation-assessment.entity.js';
import { Score } from '../../domain/value-objects/score.vo.js';
import type { AssessmentRepositoryPort } from '../../application/ports/out/assessment.repository.port.js';
import type {
  Prisma,
  PronunciationAssessment as AssessmentRow,
} from '../../../../generated/prisma/client.js';
import type { PrismaService } from '../../../../shared/infrastructure/persistence/prisma.service.js';

interface StoredWord {
  word: string;
  score: number;
  phonemes: { phoneme: string; score: number }[];
}

export class PrismaAssessmentRepository implements AssessmentRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async save(a: PronunciationAssessment): Promise<void> {
    const words: StoredWord[] = a.words.map((w) => ({
      word: w.word,
      score: w.score.value,
      phonemes: w.phonemes.map((p) => ({ phoneme: p.phoneme, score: p.score.value })),
    }));
    await this.prisma.client.pronunciationAssessment.create({
      data: {
        id: a.id,
        ownerId: a.ownerId,
        referenceText: a.referenceText,
        locale: a.locale,
        accuracy: a.scores.accuracy.value,
        fluency: a.scores.fluency.value,
        completeness: a.scores.completeness.value,
        overall: a.overall.value,
        words: words as unknown as Prisma.InputJsonValue,
        createdAt: a.createdAt,
      },
    });
  }

  async findById(id: string): Promise<PronunciationAssessment | null> {
    const r = await this.prisma.client.pronunciationAssessment.findUnique({
      where: { id },
    });
    return r && toEntity(r);
  }

  async findLatestByOwner(ownerId: string, limit: number): Promise<PronunciationAssessment[]> {
    const rows = await this.prisma.client.pronunciationAssessment.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map(toEntity);
  }
}

function toEntity(r: AssessmentRow): PronunciationAssessment {
  const words: WordResult[] = (r.words as unknown as StoredWord[]).map((w) => ({
    word: w.word,
    score: Score.of(w.score),
    phonemes: w.phonemes.map((p) => ({ phoneme: p.phoneme, score: Score.of(p.score) })),
  }));
  return PronunciationAssessment.restore({
    id: r.id,
    ownerId: r.ownerId,
    referenceText: r.referenceText,
    locale: r.locale,
    scores: {
      accuracy: Score.of(r.accuracy),
      fluency: Score.of(r.fluency),
      completeness: Score.of(r.completeness),
    },
    overall: Score.of(r.overall),
    words,
    createdAt: r.createdAt,
  });
}
