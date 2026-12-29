import { nonNegativeNumber } from './non-negative-number.js';

const read = (value: string | undefined) =>
  nonNegativeNumber({ get: () => value } as never, 'LIMIT', 10);

describe('nonNegativeNumber', () => {
  it.each([
    [undefined, 10],
    ['', 10],
    ['  ', 10],
    ['0', 0],
    ['25', 25],
  ])('reads %j as %i', (raw, expected) => {
    expect(read(raw)).toBe(expected);
  });

  it.each(['-1', 'ten', 'Infinity'])('rejects %j', (raw) => {
    expect(() => read(raw)).toThrow(/LIMIT must be a number/);
  });
});
