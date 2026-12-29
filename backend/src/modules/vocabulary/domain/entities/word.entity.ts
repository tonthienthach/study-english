import { createHash, randomUUID } from 'node:crypto';
import { Entity } from '../../../../shared/domain/entity.base.js';
import { InvalidWordError } from '../errors/invalid-word.error.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Leitner boxes: days until the next review once a word has reached that box. */
export const REVIEW_INTERVAL_DAYS = [1, 2, 4, 8, 16, 32] as const;
const LAST_BOX = REVIEW_INTERVAL_DAYS.length;

export interface WordProps {
  term: string;
  meaning: string;
  ownerId: string;
  createdAt: Date;
  /** 0 = never remembered yet, up to LAST_BOX. */
  box: number;
  dueAt: Date;
}

export class Word extends Entity {
  private constructor(
    id: string,
    public readonly term: string,
    public readonly meaning: string,
    public readonly ownerId: string,
    public readonly createdAt: Date,
    public readonly box: number,
    public readonly dueAt: Date,
  ) {
    super(id);
  }

  /** A new word is due straight away. */
  static create(props: Pick<WordProps, 'term' | 'meaning' | 'ownerId'>): Word {
    const term = props.term?.trim();
    const meaning = props.meaning?.trim();
    if (!term || !meaning) throw new InvalidWordError();
    const now = new Date();
    return new Word(randomUUID(), term, meaning, props.ownerId, now, 0, now);
  }

  static restore(id: string, props: WordProps): Word {
    return new Word(
      id,
      props.term,
      props.meaning,
      props.ownerId,
      props.createdAt,
      props.box,
      props.dueAt,
    );
  }

  /** Same for entries that differ only in letter case. One term may still have several meanings. */
  get dedupeKey(): string {
    const text = `${this.term}\n${this.meaning}`.normalize('NFC').toLowerCase();
    return createHash('sha256').update(text).digest('hex');
  }

  isDue(now: Date): boolean {
    return this.dueAt <= now;
  }

  /**
   * Remembered: next box, longer wait. Forgotten: back to the start, due again tomorrow.
   * A word that is not due is returned unchanged, so a repeated request cannot skip boxes.
   */
  review(remembered: boolean, now: Date): Word {
    if (!this.isDue(now)) return this;
    const box = remembered ? Math.min(this.box + 1, LAST_BOX) : 0;
    const days = REVIEW_INTERVAL_DAYS[Math.max(box, 1) - 1];
    return Word.restore(this.id, {
      term: this.term,
      meaning: this.meaning,
      ownerId: this.ownerId,
      createdAt: this.createdAt,
      box,
      dueAt: new Date(now.getTime() + days * DAY_MS),
    });
  }
}
