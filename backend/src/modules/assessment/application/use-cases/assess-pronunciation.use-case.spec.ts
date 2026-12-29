import { AudioTooLongError } from '../../domain/errors/audio-too-long.error.js';
import { DailyQuotaExceededError } from '../../domain/errors/daily-quota-exceeded.error.js';
import { InvalidAudioError } from '../../domain/errors/invalid-audio.error.js';
import { InvalidScoreError } from '../../domain/errors/invalid-score.error.js';
import { SpeechNotRecognizedError } from '../../domain/errors/speech-not-recognized.error.js';
import { InMemoryAssessmentQuota } from '../../infrastructure/persistence/in-memory-assessment-quota.js';
import { InMemoryAssessmentRepository } from '../../infrastructure/persistence/in-memory-assessment.repository.js';
import type { AudioConverterPort } from '../ports/out/audio-converter.port.js';
import type {
  SpeechAssessmentPort,
  SpeechAssessmentResponse,
} from '../ports/out/speech-assessment.port.js';
import { AssessPronunciationUseCase } from './assess-pronunciation.use-case.js';

const response: SpeechAssessmentResponse = {
  accuracy: 90,
  fluency: 60,
  completeness: 90,
  words: [
    { word: 'hello', score: 95, phonemes: [{ phoneme: 'h', score: 98 }] },
    { word: 'world', score: 40, phonemes: [] },
  ],
};

function setup(speechResponse = response, { dailyLimit = 0, wav = Buffer.from('wav-bytes') as Buffer } = {}) {
  const speech = { assess: vi.fn().mockResolvedValue(speechResponse) };
  const converter = { toWav16kMono: vi.fn().mockResolvedValue(wav) };
  const repo = new InMemoryAssessmentRepository();
  const useCase = new AssessPronunciationUseCase(
    speech as SpeechAssessmentPort,
    repo,
    converter as AudioConverterPort,
    new InMemoryAssessmentQuota(),
    dailyLimit,
  );
  return { speech, converter, repo, useCase, wav };
}

const command = {
  audio: Buffer.from('webm-bytes'),
  mimeType: 'audio/webm',
  referenceText: 'hello world',
  locale: 'en-US',
  ownerId: 'alice',
};

/** Header of a 16 kHz mono WAV followed by the given seconds of silence. */
function silentWav(seconds: number): Buffer {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0, 'latin1');
  head.write('WAVEfmt ', 8, 'latin1');
  head.writeUInt32LE(16, 16);
  head.writeUInt32LE(32_000, 28);
  head.write('data', 36, 'latin1');
  head.writeUInt32LE(seconds * 32_000, 40);
  return Buffer.concat([head, Buffer.alloc(seconds * 32_000)]);
}

describe('AssessPronunciationUseCase', () => {
  it('converts audio, sends the WAV to the speech engine and saves the result', async () => {
    const { speech, converter, repo, useCase, wav } = setup();

    const result = await useCase.execute(command);

    expect(converter.toWav16kMono).toHaveBeenCalledWith(command.audio, 'audio/webm');
    expect(speech.assess).toHaveBeenCalledWith({
      audio: wav,
      mimeType: 'audio/wav',
      referenceText: 'hello world',
      locale: 'en-US',
    });
    expect(result.ownerId).toBe('alice');
    expect(result.overall.value).toBe(80);
    expect(result.weakestWords(1)[0].word).toBe('world');
    expect(await repo.findById(result.id)).toBe(result);
  });

  it('rejects empty audio before calling any port', async () => {
    const { speech, converter, useCase } = setup();

    await expect(
      useCase.execute({ ...command, audio: Buffer.alloc(0) }),
    ).rejects.toBeInstanceOf(InvalidAudioError);
    expect(converter.toWav16kMono).not.toHaveBeenCalled();
    expect(speech.assess).not.toHaveBeenCalled();
  });

  it('rejects provider scores outside 0-100 and saves nothing', async () => {
    const { repo, useCase } = setup({ ...response, accuracy: 120 });

    await expect(useCase.execute(command)).rejects.toBeInstanceOf(InvalidScoreError);
    expect(await repo.findById('any')).toBeNull();
  });

  it('accepts 30 seconds of audio but not more, without calling the engine', async () => {
    await expect(setup(response, { wav: silentWav(30) }).useCase.execute(command)).resolves.toBeDefined();

    const { speech, useCase } = setup(response, { wav: silentWav(31) });
    await expect(useCase.execute(command)).rejects.toBeInstanceOf(AudioTooLongError);
    expect(speech.assess).not.toHaveBeenCalled();
  });

  describe('daily limit', () => {
    afterEach(() => vi.useRealTimers());

    it('counts recordings the engine could not score, but not ones it never received', async () => {
      const { converter, speech, useCase } = setup(response, { dailyLimit: 1 });
      converter.toWav16kMono.mockRejectedValueOnce(new Error('undecodable'));
      await expect(useCase.execute(command)).rejects.toThrow('undecodable');

      speech.assess.mockRejectedValueOnce(new SpeechNotRecognizedError('NoMatch'));
      await expect(useCase.execute(command)).rejects.toBeInstanceOf(SpeechNotRecognizedError);
      await expect(useCase.execute(command)).rejects.toBeInstanceOf(DailyQuotaExceededError);
    });

    it('lets parallel requests through only up to the limit', async () => {
      const { speech, useCase } = setup(response, { dailyLimit: 3 });
      const results = await Promise.allSettled(Array.from({ length: 10 }, () => useCase.execute(command)));
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
      expect(speech.assess).toHaveBeenCalledTimes(3);
    });

    it('stops one owner at the limit, not the others, and frees up after 24 hours', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const { speech, useCase } = setup(response, { dailyLimit: 2 });
      await useCase.execute(command);
      await useCase.execute(command);

      await expect(useCase.execute(command)).rejects.toBeInstanceOf(DailyQuotaExceededError);
      expect(speech.assess).toHaveBeenCalledTimes(2);
      await expect(useCase.execute({ ...command, ownerId: 'bob' })).resolves.toBeDefined();

      vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000 + 1);
      await expect(useCase.execute(command)).resolves.toBeDefined();
    });
  });
});
