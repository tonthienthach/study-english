export class DailyQuotaExceededError extends Error {
  constructor(limit: number) {
    super(`Daily limit of ${limit} assessments reached`);
    this.name = 'DailyQuotaExceededError';
  }
}
