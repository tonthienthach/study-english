import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { AssessmentUnavailableError } from '../../domain/errors/assessment-unavailable.error.js';
import { FfmpegAudioConverter, type SpawnFn } from './ffmpeg-audio-converter.adapter.js';

function fakeSpawn(behaviour: (proc: FakeProc) => void) {
  const calls: { cmd: string; args: string[] }[] = [];
  const spawn = ((cmd: string, args: string[]) => {
    const proc: FakeProc = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      // A killed process closes with a null exit code.
      kill: vi.fn(() => proc.emit('close', null)),
    });
    calls.push({ cmd, args });
    setImmediate(() => behaviour(proc));
    return proc;
  }) as unknown as SpawnFn;
  return { spawn, calls };
}
type FakeProc = EventEmitter & {
  stdout: PassThrough;
  stderr: PassThrough;
  kill: (signal: string) => boolean;
};

const inputOf = (calls: { args: string[] }[]) => calls[0].args[calls[0].args.indexOf('-i') + 1];

describe('FfmpegAudioConverter', () => {
  it('requests 16 kHz mono WAV and returns ffmpeg stdout', async () => {
    const { spawn, calls } = fakeSpawn((p) => {
      p.stdout.write('RIFF');
      p.stdout.write('data');
      p.emit('close', 0);
    });
    const converter = new FfmpegAudioConverter('/bin/ffmpeg', spawn);

    const out = await converter.toWav16kMono(Buffer.from('webm'), 'audio/webm');

    expect(out.toString()).toBe('RIFFdata');
    expect(calls[0].cmd).toBe('/bin/ffmpeg');
    expect(calls[0].args.join(' ')).toContain('-ac 1 -ar 16000 -f wav pipe:1');
  });

  it('allows only local audio containers and caps the decoded length', async () => {
    const { spawn, calls } = fakeSpawn((p) => p.emit('close', 0));
    await new FfmpegAudioConverter('ffmpeg', spawn, { maxOutputSeconds: 31 }).toWav16kMono(
      Buffer.from('x'),
      'audio/webm',
    );
    const args = calls[0].args.join(' ');
    expect(args).toMatch(/-protocol_whitelist file -format_whitelist \S+ -i /);
    expect(args).not.toMatch(/hls|concat/);
    expect(args).toContain('-t 31');
  });

  it.each([0, 1])('hands over the audio in a file and deletes it (exit code %i)', async (code) => {
    let seen = '';
    const { spawn, calls } = fakeSpawn((p) => {
      seen = readFileSync(inputOf(calls), 'utf8');
      p.emit('close', code);
    });
    await new FfmpegAudioConverter('ffmpeg', spawn)
      .toWav16kMono(Buffer.from('sound'), 'audio/mp4')
      .catch(() => undefined);
    expect(seen).toBe('sound');
    expect(existsSync(inputOf(calls))).toBe(false);
  });

  it('reports undecodable audio with stderr when ffmpeg exits non-zero', async () => {
    const { spawn } = fakeSpawn((p) => {
      p.stderr.write('Invalid data found');
      p.emit('close', 1);
    });
    const converter = new FfmpegAudioConverter('ffmpeg', spawn);

    await expect(converter.toWav16kMono(Buffer.from('x'), 'audio/webm')).rejects.toMatchObject({
      name: 'UndecodableAudioError',
      reason: 'ffmpeg exited with code 1: Invalid data found',
    });
  });

  it('kills ffmpeg when it hangs', async () => {
    const { spawn } = fakeSpawn(() => undefined);
    const converter = new FfmpegAudioConverter('ffmpeg', spawn, { timeoutMs: 20 });

    await expect(converter.toWav16kMono(Buffer.from('x'), 'audio/webm')).rejects.toMatchObject({
      name: 'UndecodableAudioError',
      reason: expect.stringMatching(/timed out/),
    });
  });

  it('reports the service as unavailable when the binary cannot be started', async () => {
    const { spawn } = fakeSpawn((p) => p.emit('error', new Error('ENOENT')));
    const converter = new FfmpegAudioConverter('missing', spawn);

    await expect(converter.toWav16kMono(Buffer.from('x'), 'audio/webm')).rejects.toBeInstanceOf(
      AssessmentUnavailableError,
    );
  });
});
