import { DuplicateWordError } from '../../domain/errors/duplicate-word.error.js';
import { InvalidWordError } from '../../domain/errors/invalid-word.error.js';
import { WordNotFoundError } from '../../domain/errors/word-not-found.error.js';
import { InMemoryWordRepository } from '../../infrastructure/persistence/in-memory-word.repository.js';
import { CreateWordUseCase } from './create-word.use-case.js';
import { ListDueWordsUseCase } from './list-due-words.use-case.js';
import { ListWordsUseCase } from './list-words.use-case.js';
import { ReviewWordUseCase } from './review-word.use-case.js';

function setup() {
  const repo = new InMemoryWordRepository();
  return {
    create: new CreateWordUseCase(repo),
    list: new ListWordsUseCase(repo),
    due: new ListDueWordsUseCase(repo),
    review: new ReviewWordUseCase(repo),
  };
}
const apple = { term: 'apple', meaning: 'táo', ownerId: 'alice' };
const terms = (words: { term: string }[]) => words.map((w) => w.term);

describe('vocabulary use cases', () => {
  it("stores a word and lists only the owner's", async () => {
    const { create, list } = setup();
    await create.execute(apple);
    await create.execute({ ...apple, term: 'pear', ownerId: 'bob' });
    expect(terms(await list.execute({ ownerId: 'alice' }))).toEqual(['apple']);
  });

  it('stores nothing when the word is invalid', async () => {
    const { create, list } = setup();
    await expect(create.execute({ ...apple, term: ' ' })).rejects.toBeInstanceOf(InvalidWordError);
    expect(await list.execute({ ownerId: 'alice' })).toEqual([]);
  });

  it('refuses the same word twice for one owner', async () => {
    const { create, list } = setup();
    await create.execute(apple);
    await expect(create.execute({ ...apple, term: 'Apple' })).rejects.toBeInstanceOf(DuplicateWordError);
    await create.execute({ ...apple, ownerId: 'bob' });
    await create.execute({ ...apple, meaning: 'hãng Apple' });
    expect(await list.execute({ ownerId: 'alice' })).toHaveLength(2);
  });

  it('pages through words, newest first', async () => {
    const { create, list } = setup();
    for (const term of ['a', 'b', 'c']) await create.execute({ ...apple, term });
    const first = await list.execute({ ownerId: 'alice', limit: 2 });
    expect(terms(first)).toEqual(['c', 'b']);
    const second = await list.execute({ ownerId: 'alice', limit: 2, cursor: first[1].id });
    expect(terms(second)).toEqual(['a']);
  });

  it('takes a reviewed word out of the due list and keeps its progress', async () => {
    const { create, due, list, review } = setup();
    const word = await create.execute(apple);
    expect(terms(await due.execute({ ownerId: 'alice' }))).toEqual(['apple']);
    expect(await due.execute({ ownerId: 'bob' })).toEqual([]);

    await review.execute({ id: word.id, ownerId: 'alice', remembered: true });

    expect(await due.execute({ ownerId: 'alice' })).toEqual([]);
    expect((await list.execute({ ownerId: 'alice' }))[0].box).toBe(1);
  });

  it("does not review someone else's word", async () => {
    const { create, due, review } = setup();
    const word = await create.execute(apple);
    await expect(
      review.execute({ id: word.id, ownerId: 'bob', remembered: true }),
    ).rejects.toBeInstanceOf(WordNotFoundError);
    expect(await due.execute({ ownerId: 'alice' })).toHaveLength(1);
  });
});
