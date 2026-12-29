export class DuplicateWordError extends Error {
  constructor() {
    super('This word with the same meaning is already saved');
    this.name = 'DuplicateWordError';
  }
}
