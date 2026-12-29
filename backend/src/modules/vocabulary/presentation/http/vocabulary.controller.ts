import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../../../../shared/auth/auth.guard.js';
import { CurrentUserId } from '../../../../shared/auth/current-user.decorator.js';
import { UserThrottlerGuard } from '../../../../shared/auth/user-throttler.guard.js';
import { VocabularyExceptionFilter } from './vocabulary-exception.filter.js';
import {
  CREATE_WORD_USE_CASE,
  type CreateWordPort,
} from '../../application/ports/in/create-word.port.js';
import {
  LIST_WORDS_USE_CASE,
  type ListWordsPort,
} from '../../application/ports/in/list-words.port.js';
import {
  LIST_DUE_WORDS_USE_CASE,
  type ListDueWordsPort,
} from '../../application/ports/in/list-due-words.port.js';
import {
  REVIEW_WORD_USE_CASE,
  type ReviewWordPort,
} from '../../application/ports/in/review-word.port.js';
import type { Word } from '../../domain/entities/word.entity.js';
import { CreateWordDto } from './dto/create-word.dto.js';
import { ListWordsDto } from './dto/list-words.dto.js';
import { ReviewWordDto } from './dto/review-word.dto.js';

const toResponse = (w: Word) => ({
  id: w.id,
  term: w.term,
  meaning: w.meaning,
  createdAt: w.createdAt,
  box: w.box,
  dueAt: w.dueAt,
});

@Controller('words')
@UseFilters(VocabularyExceptionFilter)
// Authenticate first so the rate limit is keyed by user; words are private to their owner.
@UseGuards(AuthGuard, UserThrottlerGuard)
@Throttle({ default: { limit: 60, ttl: 60_000 } })
export class VocabularyController {
  constructor(
    @Inject(CREATE_WORD_USE_CASE) private readonly createWord: CreateWordPort,
    @Inject(LIST_WORDS_USE_CASE) private readonly listWords: ListWordsPort,
    @Inject(LIST_DUE_WORDS_USE_CASE) private readonly listDueWords: ListDueWordsPort,
    @Inject(REVIEW_WORD_USE_CASE) private readonly reviewWord: ReviewWordPort,
  ) {}

  @Post()
  async create(@Body() dto: CreateWordDto, @CurrentUserId() ownerId: string) {
    return toResponse(await this.createWord.execute({ ...dto, ownerId }));
  }

  @Get()
  async list(@Query() { limit, cursor }: ListWordsDto, @CurrentUserId() ownerId: string) {
    return (await this.listWords.execute({ ownerId, limit, cursor })).map(toResponse);
  }

  @Get('due')
  async due(@CurrentUserId() ownerId: string) {
    return (await this.listDueWords.execute({ ownerId })).map(toResponse);
  }

  @Post(':id/review')
  @HttpCode(200)
  async review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { remembered }: ReviewWordDto,
    @CurrentUserId() ownerId: string,
  ) {
    return toResponse(await this.reviewWord.execute({ id, ownerId, remembered }));
  }
}
