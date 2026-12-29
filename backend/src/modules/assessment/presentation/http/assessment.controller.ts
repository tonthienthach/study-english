import { Body, Controller, Get, Inject, Post, UseFilters, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard } from '../../../../shared/auth/auth.guard.js';
import { CurrentUserId } from '../../../../shared/auth/current-user.decorator.js';
import { UserThrottlerGuard } from '../../../../shared/auth/user-throttler.guard.js';
import { AssessmentExceptionFilter } from './assessment-exception.filter.js';
import {
  ASSESS_PRONUNCIATION_USE_CASE,
  type AssessPronunciationPort,
} from '../../application/ports/in/assess-pronunciation.port.js';
import {
  LIST_ASSESSMENTS_USE_CASE,
  type ListAssessmentsPort,
} from '../../application/ports/in/list-assessments.port.js';
import type { PronunciationAssessment } from '../../domain/entities/pronunciation-assessment.entity.js';
import { AssessPronunciationDto } from './dto/assess-pronunciation.dto.js';

const toResponse = (a: PronunciationAssessment) => ({
  id: a.id,
  referenceText: a.referenceText,
  createdAt: a.createdAt,
  overall: a.overall.value,
  accuracy: a.scores.accuracy.value,
  fluency: a.scores.fluency.value,
  completeness: a.scores.completeness.value,
  words: a.words.map((w) => ({
    word: w.word,
    score: w.score.value,
    phonemes: w.phonemes.map((p) => ({ phoneme: p.phoneme, score: p.score.value })),
  })),
});

@Controller('assessments')
@UseFilters(AssessmentExceptionFilter)
// Order matters: authenticate first so the rate limit is keyed by user, not just IP.
@UseGuards(AuthGuard, UserThrottlerGuard)
export class AssessmentController {
  constructor(
    @Inject(ASSESS_PRONUNCIATION_USE_CASE)
    private readonly assessPronunciation: AssessPronunciationPort,
    @Inject(LIST_ASSESSMENTS_USE_CASE)
    private readonly listAssessments: ListAssessmentsPort,
  ) {}

  @Post('pronunciation')
  async assess(@Body() dto: AssessPronunciationDto, @CurrentUserId() ownerId: string) {
    const a = await this.assessPronunciation.execute({
      audio: Buffer.from(dto.audioBase64, 'base64'),
      mimeType: dto.mimeType ?? 'audio/wav',
      referenceText: dto.referenceText,
      locale: dto.locale ?? 'en-US',
      ownerId,
    });
    return toResponse(a);
  }

  /** The caller's latest assessments, newest first. Costs nothing, so it has its own looser limit. */
  @Get()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async list(@CurrentUserId() ownerId: string) {
    return (await this.listAssessments.execute({ ownerId })).map(toResponse);
  }
}
