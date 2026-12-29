import { Module } from '@nestjs/common';
import { CREATE_WORD_USE_CASE } from './application/ports/in/create-word.port.js';
import {
  WORD_REPOSITORY,
  type WordRepositoryPort,
} from './application/ports/out/word.repository.port.js';
import { CreateWordUseCase } from './application/use-cases/create-word.use-case.js';
import { InMemoryWordRepository } from './infrastructure/persistence/in-memory-word.repository.js';
import { PRISMA, type PrismaService } from '../../shared/infrastructure/persistence/prisma.service.js';
import { PrismaWordRepository } from './infrastructure/persistence/prisma-word.repository.js';
import { AuthModule } from '../../shared/auth/auth.module.js';
import { LIST_WORDS_USE_CASE } from './application/ports/in/list-words.port.js';
import { ListWordsUseCase } from './application/use-cases/list-words.use-case.js';
import { LIST_DUE_WORDS_USE_CASE } from './application/ports/in/list-due-words.port.js';
import { ListDueWordsUseCase } from './application/use-cases/list-due-words.use-case.js';
import { REVIEW_WORD_USE_CASE } from './application/ports/in/review-word.port.js';
import { ReviewWordUseCase } from './application/use-cases/review-word.use-case.js';
import { VocabularyController } from './presentation/http/vocabulary.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [VocabularyController],
  providers: [
    {
      provide: WORD_REPOSITORY,
      useFactory: (prisma: PrismaService | null): WordRepositoryPort =>
        prisma ? new PrismaWordRepository(prisma) : new InMemoryWordRepository(),
      inject: [PRISMA],
    },
    {
      provide: LIST_WORDS_USE_CASE,
      useFactory: (repo: WordRepositoryPort) => new ListWordsUseCase(repo),
      inject: [WORD_REPOSITORY],
    },
    {
      provide: LIST_DUE_WORDS_USE_CASE,
      useFactory: (repo: WordRepositoryPort) => new ListDueWordsUseCase(repo),
      inject: [WORD_REPOSITORY],
    },
    {
      provide: REVIEW_WORD_USE_CASE,
      useFactory: (repo: WordRepositoryPort) => new ReviewWordUseCase(repo),
      inject: [WORD_REPOSITORY],
    },
    {
      provide: CREATE_WORD_USE_CASE,
      useFactory: (repo: WordRepositoryPort) => new CreateWordUseCase(repo),
      inject: [WORD_REPOSITORY],
    },
  ],
})
export class VocabularyModule {}
