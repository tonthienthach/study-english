import { wavDurationSeconds } from './wav-duration.js';

/** 16 kHz mono 16-bit WAV with an extra LIST chunk, as ffmpeg writes it. */
export function wav(seconds: number, declaredSize?: number): Buffer {
  const data = Buffer.alloc(seconds * 32_000);
  const chunk = (id: string, body: Buffer, size = body.length) => {
    const head = Buffer.alloc(8);
    head.write(id, 'latin1');
    head.writeUInt32LE(size, 4);
    return Buffer.concat([head, body]);
  };
  const fmt = Buffer.alloc(16);
  fmt.writeUInt16LE(1, 0);
  fmt.writeUInt16LE(1, 2);
  fmt.writeUInt32LE(16_000, 4);
  fmt.writeUInt32LE(32_000, 8);
  fmt.writeUInt16LE(2, 12);
  fmt.writeUInt16LE(16, 14);
  return Buffer.concat([
    Buffer.from('RIFF\xff\xff\xff\xffWAVE', 'latin1'),
    chunk('fmt ', fmt),
    chunk('LIST', Buffer.from('INFO')),
    chunk('data', data, declaredSize),
  ]);
}

describe('wavDurationSeconds', () => {
  it('measures a WAV', () => {
    expect(wavDurationSeconds(wav(2))).toBe(2);
  });

  it('measures a piped WAV whose declared size is unknown', () => {
    expect(wavDurationSeconds(wav(3, 0xffffffff))).toBe(3);
  });

  it.each([
    ['other bytes', Buffer.from('not audio at all')],
    ['an empty buffer', Buffer.alloc(0)],
    ['a WAV cut before its data', wav(1).subarray(0, 40)],
  ])('returns null for %s', (_name, bytes) => {
    expect(wavDurationSeconds(bytes)).toBeNull();
  });
});
