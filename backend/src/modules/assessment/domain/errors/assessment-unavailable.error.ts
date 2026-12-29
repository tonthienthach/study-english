/** Scoring failed for a reason the user cannot fix: engine down, quota used up, timeout, ffmpeg missing. */
export class AssessmentUnavailableError extends Error {
  constructor(
    public readonly reason: string,
    options?: ErrorOptions,
  ) {
    super('Pronunciation assessment is temporarily unavailable', options);
    this.name = 'AssessmentUnavailableError';
  }
}
