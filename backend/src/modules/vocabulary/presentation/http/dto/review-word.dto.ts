import { IsBoolean } from 'class-validator';

export class ReviewWordDto {
  @IsBoolean()
  remembered!: boolean;
}
