import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { AssessmentUnavailableError } from '../../domain/errors/assessment-unavailable.error.js';
import { AudioTooLongError } from '../../domain/errors/audio-too-long.error.js';
import { DailyQuotaExceededError } from '../../domain/errors/daily-quota-exceeded.error.js';
import { InvalidAudioError } from '../../domain/errors/invalid-audio.error.js';
import { InvalidScoreError } from '../../domain/errors/invalid-score.error.js';
import { SpeechNotRecognizedError } from '../../domain/errors/speech-not-recognized.error.js';
import { UndecodableAudioError } from '../../domain/errors/undecodable-audio.error.js';

/** `code` lets the client tell apart errors that share a status. */
const RESPONSES = new Map<unknown, { status: HttpStatus; code: string }>([
  [InvalidAudioError, { status: HttpStatus.BAD_REQUEST, code: 'INVALID_AUDIO' }],
  [AudioTooLongError, { status: HttpStatus.PAYLOAD_TOO_LARGE, code: 'AUDIO_TOO_LONG' }],
  [UndecodableAudioError, { status: HttpStatus.UNPROCESSABLE_ENTITY, code: 'UNDECODABLE_AUDIO' }],
  [SpeechNotRecognizedError, { status: HttpStatus.UNPROCESSABLE_ENTITY, code: 'NO_SPEECH' }],
  [DailyQuotaExceededError, { status: HttpStatus.TOO_MANY_REQUESTS, code: 'DAILY_QUOTA_EXCEEDED' }],
  // The engine answered with something unusable.
  [InvalidScoreError, { status: HttpStatus.BAD_GATEWAY, code: 'ASSESSMENT_UNAVAILABLE' }],
  [AssessmentUnavailableError, { status: HttpStatus.SERVICE_UNAVAILABLE, code: 'ASSESSMENT_UNAVAILABLE' }],
]);

/** Maps the module's domain errors to HTTP. Internal reasons are logged, never sent to the client. */
@Catch(
  InvalidAudioError,
  AudioTooLongError,
  UndecodableAudioError,
  SpeechNotRecognizedError,
  DailyQuotaExceededError,
  InvalidScoreError,
  AssessmentUnavailableError,
)
export class AssessmentExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(AssessmentExceptionFilter.name);

  catch(error: Error & { reason?: string }, host: ArgumentsHost): void {
    const { status, code } = RESPONSES.get(error.constructor)!;
    const detail = `${error.name}: ${error.reason ?? error.message}`;
    if (status >= 500) this.logger.error(detail);
    else if (error.reason) this.logger.warn(detail);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ statusCode: status, code, message: error.message });
  }
}
