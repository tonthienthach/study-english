/** The uploaded bytes are not audio we can decode (corrupt file, unsupported format). */
export class UndecodableAudioError extends Error {
  constructor(public readonly reason: string) {
    super('Audio could not be decoded');
    this.name = 'UndecodableAudioError';
  }
}
