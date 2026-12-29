import type {
  SpeechAssessmentPort,
  SpeechAssessmentRequest,
  SpeechAssessmentResponse,
} from '../../application/ports/out/speech-assessment.port.js';
import { AssessmentUnavailableError } from '../../domain/errors/assessment-unavailable.error.js';
import { SpeechNotRecognizedError } from '../../domain/errors/speech-not-recognized.error.js';

export interface AzureSpeechConfig {
  key: string;
  region: string;
  timeoutMs?: number;
}

interface AzureScore {
  AccuracyScore?: number;
  FluencyScore?: number;
  CompletenessScore?: number;
}

/** The short-audio REST API puts scores on the item itself; the Speech SDK JSON nests them. */
type Scored<T = unknown> = T & AzureScore & { PronunciationAssessment?: AzureScore };

interface AzureDetailedResponse {
  RecognitionStatus: string;
  NBest?: Scored<{
    Words?: Scored<{ Word: string; Phonemes?: Scored<{ Phoneme: string }>[] }>[];
  }>[];
}

/** Statuses caused by the recording itself, as opposed to a service failure. */
const NO_SPEECH_STATUSES = new Set(['NoMatch', 'InitialSilenceTimeout', 'BabbleTimeout']);

const scoresOf = (item: Scored): AzureScore => item.PronunciationAssessment ?? item;

/**
 * Azure Speech "short audio" REST pronunciation assessment.
 * Expects 16 kHz mono PCM WAV, up to 30 seconds.
 * https://learn.microsoft.com/azure/ai-services/speech-service/rest-speech-to-text-short
 */
export class AzureSpeechAssessmentAdapter implements SpeechAssessmentPort {
  constructor(private readonly config: AzureSpeechConfig) {}

  async assess(request: SpeechAssessmentRequest): Promise<SpeechAssessmentResponse> {
    const body = await this.call(request);
    if (NO_SPEECH_STATUSES.has(body.RecognitionStatus)) {
      throw new SpeechNotRecognizedError(body.RecognitionStatus);
    }
    const best = body.NBest?.[0];
    if (body.RecognitionStatus !== 'Success' || !best) {
      throw new AssessmentUnavailableError(
        `Azure Speech recognition status: ${body.RecognitionStatus}`,
      );
    }

    const { AccuracyScore, FluencyScore, CompletenessScore } = scoresOf(best);
    // Never turn an unexpected response shape into a silent score of 0.
    if (
      AccuracyScore === undefined ||
      FluencyScore === undefined ||
      CompletenessScore === undefined
    ) {
      throw new AssessmentUnavailableError('Azure Speech response has no pronunciation scores');
    }
    return {
      accuracy: AccuracyScore,
      fluency: FluencyScore,
      completeness: CompletenessScore,
      // Omitted words may carry no score: 0 is the right value for a word that was not said.
      words: (best.Words ?? []).map((w) => ({
        word: w.Word,
        score: scoresOf(w).AccuracyScore ?? 0,
        // A phoneme without a score is unknown, not wrong, so leave it out.
        phonemes: (w.Phonemes ?? []).flatMap((p) => {
          const score = scoresOf(p).AccuracyScore;
          return score === undefined ? [] : [{ phoneme: p.Phoneme, score }];
        }),
      })),
    };
  }

  private async call(request: SpeechAssessmentRequest): Promise<AzureDetailedResponse> {
    const params = Buffer.from(
      JSON.stringify({
        ReferenceText: request.referenceText,
        GradingSystem: 'HundredMark',
        Granularity: 'Phoneme',
        Dimension: 'Comprehensive',
        EnableMiscue: true,
      }),
    ).toString('base64');

    const url =
      `https://${this.config.region}.stt.speech.microsoft.com` +
      '/speech/recognition/conversation/cognitiveservices/v1' +
      `?language=${encodeURIComponent(request.locale)}&format=detailed`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': this.config.key,
          'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
          Accept: 'application/json',
          'Pronunciation-Assessment': params,
        },
        body: new Uint8Array(request.audio),
        signal: AbortSignal.timeout(this.config.timeoutMs ?? 20_000),
      });
      if (!res.ok) throw new AssessmentUnavailableError(`Azure Speech returned HTTP ${res.status}`);
      return (await res.json()) as AzureDetailedResponse;
    } catch (cause) {
      if (cause instanceof AssessmentUnavailableError) throw cause;
      const detail = cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause);
      throw new AssessmentUnavailableError(`Azure Speech request failed: ${detail}`, { cause });
    }
  }
}
