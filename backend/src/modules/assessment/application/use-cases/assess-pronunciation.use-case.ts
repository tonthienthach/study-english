import { PronunciationAssessment } from '../../domain/entities/pronunciation-assessment.entity.js';
import { AudioTooLongError } from '../../domain/errors/audio-too-long.error.js';
import { DailyQuotaExceededError } from '../../domain/errors/daily-quota-exceeded.error.js';
import { InvalidAudioError } from '../../domain/errors/invalid-audio.error.js';
import { Score } from '../../domain/value-objects/score.vo.js';
import { MAX_AUDIO_SECONDS, wavDurationSeconds } from '../../domain/wav-duration.js';
import type {
  AssessPronunciationCommand,
  AssessPronunciationPort,
} from '../ports/in/assess-pronunciation.port.js';
import type { AudioConverterPort } from '../ports/out/audio-converter.port.js';
import type { AssessmentQuotaPort } from '../ports/out/assessment-quota.port.js';
import type { AssessmentRepositoryPort } from '../ports/out/assessment.repository.port.js';
import type { SpeechAssessmentPort } from '../ports/out/speech-assessment.port.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export class AssessPronunciationUseCase implements AssessPronunciationPort {
  constructor(
    private readonly speech: SpeechAssessmentPort,
    private readonly assessments: AssessmentRepositoryPort,
    private readonly converter: AudioConverterPort,
    private readonly quota: AssessmentQuotaPort,
    /** Engine calls allowed per owner in any 24 hours; 0 = unlimited. */
    private readonly dailyLimit = 0,
  ) {}

  async execute(command: AssessPronunciationCommand): Promise<PronunciationAssessment> {
    if (command.audio.length === 0) throw new InvalidAudioError();

    const wav = await this.converter.toWav16kMono(command.audio, command.mimeType);
    const seconds = wavDurationSeconds(wav);
    if (seconds !== null && seconds > MAX_AUDIO_SECONDS) {
      throw new AudioTooLongError(MAX_AUDIO_SECONDS);
    }
    // Last step before the paid engine: a recording it hears nothing in may still be billed.
    if (this.dailyLimit > 0) {
      const now = new Date();
      const since = new Date(now.getTime() - DAY_MS);
      if (!(await this.quota.tryConsume(command.ownerId, this.dailyLimit, since, now))) {
        throw new DailyQuotaExceededError(this.dailyLimit);
      }
    }
    const raw = await this.speech.assess({
      audio: wav,
      mimeType: 'audio/wav',
      referenceText: command.referenceText,
      locale: command.locale,
    });

    const assessment = PronunciationAssessment.create({
      ownerId: command.ownerId,
      referenceText: command.referenceText,
      locale: command.locale,
      scores: {
        accuracy: Score.of(raw.accuracy),
        fluency: Score.of(raw.fluency),
        completeness: Score.of(raw.completeness),
      },
      words: raw.words.map((w) => ({
        word: w.word,
        score: Score.of(w.score),
        phonemes: w.phonemes.map((p) => ({
          phoneme: p.phoneme,
          score: Score.of(p.score),
        })),
      })),
    });

    await this.assessments.save(assessment);
    return assessment;
  }
}
