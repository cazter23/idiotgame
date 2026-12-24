import type { GaryPokeKind, TitlePokeTarget } from '../render/title-scene';

/** Short, earnest title-screen reactions when the diorama is poked. */
export const TITLE_QUIPS: Record<TitlePokeTarget, readonly string[]> = {
  gary: ['almost!!', 'so close!!', 'hi sun!!', 'my beanie!!', 'whoa!!'],
  marmot: ['squeak!!', 'me too!!', 'up!!', '!!!'],
  sun: ['warm!!', 'shiny!!', 'oooh!!'],
};

/** Gary's quips for his three escalating poke reactions. */
export const GARY_REACTION_QUIPS: Record<GaryPokeKind, readonly string[]> = {
  beanie: ['my beanie!!', 'catch it!!', 'hey!! my hat!!'],
  teeter: ['WHOA WHOA!!', 'too close!!', 'almost fell!!'],
  spin: ['ghost??', 'who did that?!', 'must be wind'],
};

/** Quips when a drag-to-gust blows hard across the title diorama. */
export const GUST_QUIPS: readonly string[] = ['WHOA!!', 'breezy!!', 'so windy!!', 'my hat!!'];

/** Cheeky Locker celebration quips when equipping or buying gear on the Title stage. */
export const LOCKER_QUIPS: readonly string[] = [
  'HR approved!',
  'Very aerodynamic.',
  'Does this come in XL?',
  'Wait till the bears see this.',
  'Expense report filed!',
];

/** Cycles through each landmark's quips and each reaction pool independently. */
export class TitleQuipPicker {
  private readonly nextIndex: Record<TitlePokeTarget, number> = { gary: 0, marmot: 0, sun: 0 };
  private readonly reactionIndex: Record<GaryPokeKind, number> = { beanie: 0, teeter: 0, spin: 0 };
  private gustIndex = 0;
  private lockerIndex = 0;

  next(target: TitlePokeTarget, garyReaction?: GaryPokeKind): string {
    if (target === 'gary' && garyReaction) {
      const lines = GARY_REACTION_QUIPS[garyReaction];
      const index = this.reactionIndex[garyReaction];
      this.reactionIndex[garyReaction] = (index + 1) % lines.length;
      return lines[index];
    }
    const lines = TITLE_QUIPS[target];
    const line = lines[this.nextIndex[target] % lines.length];
    this.nextIndex[target] = (this.nextIndex[target] + 1) % lines.length;
    return line;
  }

  nextGust(): string {
    const line = GUST_QUIPS[this.gustIndex];
    this.gustIndex = (this.gustIndex + 1) % GUST_QUIPS.length;
    return line;
  }

  nextLocker(): string {
    const line = LOCKER_QUIPS[this.lockerIndex];
    this.lockerIndex = (this.lockerIndex + 1) % LOCKER_QUIPS.length;
    return line;
  }
}
