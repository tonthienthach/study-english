import { AssessmentUnavailableError } from '../../domain/errors/assessment-unavailable.error.js';
import { SpeechNotRecognizedError } from '../../domain/errors/speech-not-recognized.error.js';
import { AzureSpeechAssessmentAdapter } from './azure-speech-assessment.adapter.js';

const request = {
  audio: Buffer.from('wav'),
  mimeType: 'audio/wav',
  referenceText: 'Good morning.',
  locale: 'en-US',
};

const adapter = new AzureSpeechAssessmentAdapter({ key: 'k', region: 'eastus' });

/** Trimmed copy of the sample response in Microsoft's short-audio REST documentation. */
const REST_RESPONSE = {
  RecognitionStatus: 'Success',
  DisplayText: 'Good morning.',
  NBest: [
    {
      Confidence: 0.98503506,
      Display: 'Good morning.',
      AccuracyScore: 91,
      FluencyScore: 82,
      CompletenessScore: 100,
      PronScore: 95.1,
      Words: [
        { Word: 'good', AccuracyScore: 88, ErrorType: 'None' },
        {
          Word: 'morning',
          AccuracyScore: 70,
          ErrorType: 'Mispronunciation',
          Phonemes: [{ Phoneme: 'm', AccuracyScore: 65 }, { Phoneme: 'ao' }],
        },
      ],
    },
  ],
};

function mockFetch(body: unknown, status = 200) {
  const fn = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('AzureSpeechAssessmentAdapter', () => {
  it('sends key, region URL, a timeout and a base64 assessment config', async () => {
    const fetchMock = mockFetch(REST_RESPONSE);

    await adapter.assess(request);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('https://eastus.stt.speech.microsoft.com/');
    expect(url).toContain('language=en-US');
    expect(init.headers['Ocp-Apim-Subscription-Key']).toBe('k');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const config = JSON.parse(
      Buffer.from(init.headers['Pronunciation-Assessment'], 'base64').toString(),
    );
    expect(config).toMatchObject({
      ReferenceText: 'Good morning.',
      GradingSystem: 'HundredMark',
      Granularity: 'Phoneme',
    });
  });

  it('reads the flat scores returned by the REST API', async () => {
    mockFetch(REST_RESPONSE);

    await expect(adapter.assess(request)).resolves.toEqual({
      accuracy: 91,
      fluency: 82,
      completeness: 100,
      words: [
        { word: 'good', score: 88, phonemes: [] },
        { word: 'morning', score: 70, phonemes: [{ phoneme: 'm', score: 65 }] },
      ],
    });
  });

  it('also reads scores nested under PronunciationAssessment (Speech SDK shape)', async () => {
    mockFetch({
      RecognitionStatus: 'Success',
      NBest: [
        {
          PronunciationAssessment: { AccuracyScore: 91, FluencyScore: 82, CompletenessScore: 100 },
          Words: [
            {
              Word: 'hello',
              PronunciationAssessment: { AccuracyScore: 88 },
              Phonemes: [{ Phoneme: 'h', PronunciationAssessment: { AccuracyScore: 70 } }],
            },
          ],
        },
      ],
    });

    await expect(adapter.assess(request)).resolves.toEqual({
      accuracy: 91,
      fluency: 82,
      completeness: 100,
      words: [{ word: 'hello', score: 88, phonemes: [{ phoneme: 'h', score: 70 }] }],
    });
  });

  it('scores an omitted word 0', async () => {
    const best = REST_RESPONSE.NBest[0];
    mockFetch({
      ...REST_RESPONSE,
      NBest: [{ ...best, Words: [{ Word: 'good', ErrorType: 'Omission' }] }],
    });
    const { words } = await adapter.assess(request);
    expect(words).toEqual([{ word: 'good', score: 0, phonemes: [] }]);
  });

  it('fails instead of reporting 0 when the response has no scores', async () => {
    mockFetch({ RecognitionStatus: 'Success', NBest: [{ Words: [] }] });
    await expect(adapter.assess(request)).rejects.toMatchObject({
      name: 'AssessmentUnavailableError',
      reason: expect.stringMatching(/no pronunciation scores/),
    });
  });

  it.each(['NoMatch', 'InitialSilenceTimeout', 'BabbleTimeout'])(
    'reports %s as unrecognised speech',
    async (status) => {
      mockFetch({ RecognitionStatus: status });
      await expect(adapter.assess(request)).rejects.toBeInstanceOf(SpeechNotRecognizedError);
    },
  );

  it.each([401, 429, 500])('reports HTTP %i as unavailable', async (status) => {
    mockFetch({}, status);
    await expect(adapter.assess(request)).rejects.toMatchObject({
      name: 'AssessmentUnavailableError',
      reason: `Azure Speech returned HTTP ${status}`,
    });
  });

  it('reports a status of Error as unavailable', async () => {
    mockFetch({ RecognitionStatus: 'Error' });
    await expect(adapter.assess(request)).rejects.toBeInstanceOf(AssessmentUnavailableError);
  });

  it('gives up when Azure does not answer in time', async () => {
    vi.stubGlobal(
      'fetch',
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
        }),
    );
    const impatient = new AzureSpeechAssessmentAdapter({ key: 'k', region: 'r', timeoutMs: 20 });
    await expect(impatient.assess(request)).rejects.toMatchObject({
      name: 'AssessmentUnavailableError',
      reason: expect.stringMatching(/TimeoutError/),
    });
  });
});
