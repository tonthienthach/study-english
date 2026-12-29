import { InvalidWordError } from '../errors/invalid-word.error.js';
import { Word } from './word.entity.js';

const DAY = 24 * 60 * 60 * 1000;
const props = { term: 'apple', meaning: 'táo', ownerId: 'alice' };

describe('Word', () => {
  it('trims its text and is due immediately', () => {
    const word = Word.create({ ...props, term: ' apple ', meaning: ' táo ' });
    expect(word).toMatchObject({ term: 'apple', meaning: 'táo', ownerId: 'alice', box: 0 });
    expect(word.isDue(new Date())).toBe(true);
  });

  it.each([
    { ...props, term: ' ' },
    { ...props, meaning: '' },
  ])('rejects blank text %j', (input) => {
    expect(() => Word.create(input)).toThrow(InvalidWordError);
  });

  it('treats entries differing only in case as the same, but not other meanings', () => {
    const key = (term: string, meaning: string) => Word.create({ ...props, term, meaning }).dedupeKey;
    expect(key('Bank', 'Ngân hàng')).toBe(key('bank ', 'ngân hàng'.normalize('NFD')));
    expect(key('bank', 'ngân hàng')).not.toBe(key('bank', 'bờ sông'));
  });

  it('waits longer after each success, up to 32 days', () => {
    let word = Word.create(props);
    const waits: number[] = [];
    for (let i = 0; i < 8; i++) {
      const now = word.dueAt;
      word = word.review(true, now);
      waits.push((word.dueAt.getTime() - now.getTime()) / DAY);
    }
    expect(waits).toEqual([1, 2, 4, 8, 16, 32, 32, 32]);
    expect(word.box).toBe(6);
  });

  it('starts over when forgotten', () => {
    let word = Word.create(props);
    word = word.review(true, word.dueAt);
    word = word.review(true, word.dueAt);
    const now = word.dueAt;
    word = word.review(false, now);
    expect(word.box).toBe(0);
    expect(word.dueAt.getTime() - now.getTime()).toBe(DAY);
  });

  it('ignores a review before the word is due', () => {
    const word = Word.create(props);
    const once = word.review(true, word.dueAt);
    expect(once.review(true, word.dueAt)).toBe(once);
  });
});
