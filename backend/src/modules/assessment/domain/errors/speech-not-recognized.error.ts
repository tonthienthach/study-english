/** The recording is playable but contains no speech the engine could match (silence, noise, wrong language). */
export class SpeechNotRecognizedError extends Error {
  constructor(public readonly reason: string) {
    super('No recognisable speech in the recording');
    this.name = 'SpeechNotRecognizedError';
  }
}
