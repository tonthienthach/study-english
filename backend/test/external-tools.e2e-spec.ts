import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FfmpegAudioConverter } from '../src/modules/assessment/infrastructure/audio/ffmpeg-audio-converter.adapter.js';
import { AzureSpeechAssessmentAdapter } from '../src/modules/assessment/infrastructure/speech/azure-speech-assessment.adapter.js';
import { UndecodableAudioError } from '../src/modules/assessment/domain/errors/undecodable-audio.error.js';
import { wavDurationSeconds } from '../src/modules/assessment/domain/wav-duration.js';

/** 44.1 kHz stereo 16-bit silence: a format that really needs converting. */
function stereoWav(seconds: number): Buffer {
  const rate = 44_100 * 4;
  const wav = Buffer.alloc(44 + seconds * rate);
  wav.write('RIFF', 0, 'latin1');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8, 'latin1');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(44_100, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36, 'latin1');
  wav.writeUInt32LE(seconds * rate, 40);
  return wav;
}

// TEST_FFMPEG=ffmpeg npm run test:e2e  (CI always runs this)
describe.skipIf(!process.env.TEST_FFMPEG)('real ffmpeg', () => {
  const converter = new FfmpegAudioConverter(process.env.TEST_FFMPEG, undefined, {
    maxOutputSeconds: 31,
  });

  it('produces 16 kHz mono WAV of the same length', async () => {
    const out = await converter.toWav16kMono(stereoWav(2), 'audio/wav');
    expect(out.readUInt16LE(22)).toBe(1);
    expect(out.readUInt32LE(24)).toBe(16_000);
    expect(wavDurationSeconds(out)).toBeCloseTo(2, 1);
  });

  // MP4 with its index at the end is what a pipe cannot read; WebM/Opus is what Chrome records.
  it.each([
    ['recording.mp4', ['-c:a', 'aac']],
    ['recording.webm', ['-c:a', 'libopus', '-ar', '48000']],
  ])('decodes a browser-style %s', async (name, codec) => {
    const dir = mkdtempSync(join(tmpdir(), 'study-english-test-'));
    try {
      writeFileSync(join(dir, 'in.wav'), stereoWav(2));
      const made = spawnSync(process.env.TEST_FFMPEG!, ['-loglevel', 'error', '-i', join(dir, 'in.wav'), ...codec, join(dir, name)]);
      expect(made.stderr.toString()).toBe('');
      const out = await converter.toWav16kMono(readFileSync(join(dir, name)), 'audio/x');
      expect(wavDurationSeconds(out)).toBeCloseTo(2, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('stops decoding just past the limit', async () => {
    const out = await converter.toWav16kMono(stereoWav(40), 'audio/wav');
    expect(wavDurationSeconds(out)).toBeCloseTo(31, 1);
  });

  it.each([
    ['garbage', 'not audio'],
    ['a playlist that points at a local file', '#EXTM3U\n#EXTINF:1,\nfile:///etc/hostname\n#EXT-X-ENDLIST\n'],
  ])('refuses %s', async (_name, input) => {
    await expect(converter.toWav16kMono(Buffer.from(input), 'audio/webm')).rejects.toBeInstanceOf(
      UndecodableAudioError,
    );
  });
});

// Uses real Azure quota. Set TEST_AZURE_SPEECH_KEY, TEST_AZURE_SPEECH_REGION and TEST_AZURE_WAV:
// a 16 kHz mono WAV of someone saying "Good morning."
const { TEST_AZURE_SPEECH_KEY: key, TEST_AZURE_SPEECH_REGION: region, TEST_AZURE_WAV: file } = process.env;
describe.skipIf(!key || !region || !file)('real Azure Speech', () => {
  it('scores a clear recording well above zero', async () => {
    const result = await new AzureSpeechAssessmentAdapter({ key: key!, region: region! }).assess({
      audio: readFileSync(file!),
      mimeType: 'audio/wav',
      referenceText: 'Good morning.',
      locale: 'en-US',
    });
    console.log(JSON.stringify(result, null, 2));
    expect(result.accuracy).toBeGreaterThan(30);
    expect(result.words.map((w) => w.word.toLowerCase())).toEqual(['good', 'morning']);
    expect(result.words[0].phonemes.length).toBeGreaterThan(0);
  }, 30_000);
});
