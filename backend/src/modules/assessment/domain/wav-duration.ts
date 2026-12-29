/** Longest recording accepted; also the limit of Azure's short-audio pronunciation assessment. */
export const MAX_AUDIO_SECONDS = 30;

/** Length of a PCM WAV in seconds, or null when the bytes are not a readable WAV. */
export function wavDurationSeconds(wav: Buffer): number | null {
  if (
    wav.length < 12 ||
    wav.toString('latin1', 0, 4) !== 'RIFF' ||
    wav.toString('latin1', 8, 12) !== 'WAVE'
  ) {
    return null;
  }
  let byteRate = 0;
  for (let at = 12; at + 8 <= wav.length; ) {
    const id = wav.toString('latin1', at, at + 4);
    const size = wav.readUInt32LE(at + 4);
    const start = at + 8;
    if (id === 'fmt ' && start + 12 <= wav.length) byteRate = wav.readUInt32LE(start + 8);
    // A piped WAV declares 0xFFFFFFFF as its size, so never trust more than what is there.
    if (id === 'data') return byteRate ? Math.min(size, wav.length - start) / byteRate : null;
    at = start + size + (size % 2);
  }
  return null;
}
