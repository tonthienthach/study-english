import { spawn as nodeSpawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AudioConverterPort } from '../../application/ports/out/audio-converter.port.js';
import { AssessmentUnavailableError } from '../../domain/errors/assessment-unavailable.error.js';
import { UndecodableAudioError } from '../../domain/errors/undecodable-audio.error.js';

export type SpawnFn = typeof nodeSpawn;

export interface FfmpegOptions {
  /** Kill ffmpeg after this long. */
  timeoutMs?: number;
  /** Stop decoding here, so a tiny file cannot expand into hours of PCM. */
  maxOutputSeconds?: number;
}

/** What browsers record (WebM, MP4, Ogg) plus WAV. Leaves out playlists, which can open other files. */
const FORMATS = 'matroska,webm,mov,mp4,m4a,ogg,wav';

/**
 * Converts audio through the ffmpeg binary. The input goes through a temporary file, not stdin:
 * an MP4 can keep its index at the end (Safari), which ffmpeg can only reach by seeking.
 */
export class FfmpegAudioConverter implements AudioConverterPort {
  private readonly timeoutMs: number;
  private readonly maxOutputSeconds: number;

  constructor(
    private readonly ffmpegPath = 'ffmpeg',
    private readonly spawn: SpawnFn = nodeSpawn,
    options: FfmpegOptions = {},
  ) {
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxOutputSeconds = options.maxOutputSeconds ?? 60;
  }

  async toWav16kMono(audio: Buffer, _mimeType: string): Promise<Buffer> {
    let dir: string | undefined;
    try {
      const input = await (async () => {
        dir = await mkdtemp(join(tmpdir(), 'study-english-'));
        const path = join(dir, 'input');
        await writeFile(path, audio, { mode: 0o600 });
        return path;
      })().catch((cause: Error) => {
        throw new AssessmentUnavailableError(`Cannot store audio: ${cause.message}`, { cause });
      });
      return await this.run(input);
    } finally {
      // Retries: Windows keeps the file locked for a moment after ffmpeg is killed.
      if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
    }
  }

  private run(input: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const args = [
        '-hide_banner',
        '-loglevel', 'error',
        // Uploads are untrusted: no network, and only plain audio containers.
        '-protocol_whitelist', 'file',
        '-format_whitelist', FORMATS,
        '-i', input,
        '-vn',
        '-t', String(this.maxOutputSeconds),
        '-ac', '1',
        '-ar', '16000',
        '-f', 'wav',
        'pipe:1',
      ];
      const proc = this.spawn(this.ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        proc.kill('SIGKILL');
      }, this.timeoutMs);

      const out: Buffer[] = [];
      const err: Buffer[] = [];
      proc.stdout.on('data', (c: Buffer) => out.push(c));
      proc.stderr.on('data', (c: Buffer) => err.push(c));
      proc.on('error', (cause) => {
        clearTimeout(timer);
        reject(new AssessmentUnavailableError(`Cannot run ffmpeg: ${cause.message}`, { cause }));
      });
      proc.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) {
          return reject(new UndecodableAudioError(`ffmpeg timed out after ${this.timeoutMs} ms`));
        }
        if (code === 0) return resolve(Buffer.concat(out));
        const detail = Buffer.concat(err).toString().trim();
        reject(new UndecodableAudioError(`ffmpeg exited with code ${code}: ${detail}`));
      });
    });
  }
}
