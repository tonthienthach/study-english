/** Also used for another user's word, so ids cannot be probed. */
export class WordNotFoundError extends Error {
  constructor() {
    super('Word not found');
    this.name = 'WordNotFoundError';
  }
}
