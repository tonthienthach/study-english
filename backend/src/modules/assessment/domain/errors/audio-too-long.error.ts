export class AudioTooLongError extends Error {
  constructor(maxSeconds: number) {
    super(`Audio must not be longer than ${maxSeconds} seconds`);
    this.name = 'AudioTooLongError';
  }
}
