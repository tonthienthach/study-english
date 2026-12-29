import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { DuplicateWordError } from '../../domain/errors/duplicate-word.error.js';
import { InvalidWordError } from '../../domain/errors/invalid-word.error.js';
import { WordNotFoundError } from '../../domain/errors/word-not-found.error.js';

const RESPONSES = new Map<unknown, { status: HttpStatus; code: string }>([
  [InvalidWordError, { status: HttpStatus.BAD_REQUEST, code: 'INVALID_WORD' }],
  [WordNotFoundError, { status: HttpStatus.NOT_FOUND, code: 'WORD_NOT_FOUND' }],
  [DuplicateWordError, { status: HttpStatus.CONFLICT, code: 'DUPLICATE_WORD' }],
]);

/** Maps the module's domain errors to HTTP. */
@Catch(InvalidWordError, WordNotFoundError, DuplicateWordError)
export class VocabularyExceptionFilter implements ExceptionFilter {
  catch(error: Error, host: ArgumentsHost): void {
    const { status, code } = RESPONSES.get(error.constructor)!;
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ statusCode: status, code, message: error.message });
  }
}
