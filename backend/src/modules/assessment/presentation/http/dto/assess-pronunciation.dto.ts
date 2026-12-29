import { IsBase64, IsOptional, Matches } from 'class-validator';
import { IsCleanText } from '../../../../../shared/http/is-clean-text.decorator.js';

export class AssessPronunciationDto {
  /** At most what fits in one 30-second recording. */
  @IsCleanText(500)
  referenceText!: string;

  @IsBase64()
  audioBase64!: string;

  @Matches(/^audio\/[\w.+-]{1,50}$/)
  @IsOptional()
  mimeType?: string;

  /** Language and region, e.g. "en-US". */
  @Matches(/^[a-z]{2,3}-[A-Z]{2}$/)
  @IsOptional()
  locale?: string;
}
