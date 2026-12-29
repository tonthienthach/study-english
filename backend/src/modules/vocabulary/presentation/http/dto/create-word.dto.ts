import { IsCleanText } from '../../../../../shared/http/is-clean-text.decorator.js';

export class CreateWordDto {
  @IsCleanText(100)
  term!: string;

  @IsCleanText(500)
  meaning!: string;
}
