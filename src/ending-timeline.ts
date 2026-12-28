export const chapters = [
  { name: 'The porch', start: 0 },
  { name: 'Six mountains', start: 7 },
  { name: 'One last miracle', start: 19 },
  { name: 'Heaven HR', start: 34 },
  { name: 'Credits', start: 43 },
  { name: 'One more mountain', start: 53 },
] as const;

export const endTime = 62;
export const musicEnd = chapters[5].start;
export const cues = [
  [0.52, 'thud'], [2, 'chime'], [4.4, 'wow'],
  [7, 'shutter'], [9, 'shutter'], [11, 'shutter'], [13, 'shutter'], [15, 'shutter'], [17, 'shutter'],
  [19.5, 'paper'], [20.6, 'thud'], [21.2, 'thud'], [22, 'paper'], [24, 'huh'], [31.2, 'thanks'],
  [34.4, 'paper'], [35.1, 'thud'], [35.4, 'paper'], [39, 'stamp'], [41.2, 'thud'],
  [43, 'chime'], [53.7, 'notice'], [56, 'sweat'], [57, 'breeze'], [59, 'paper'], [59.5, 'thud'], [61, 'thud'],
] as const;
export type CutsceneCue = typeof cues[number][1] | import('./audio/story-audio').StorySound;

export class EndingTimeline {
  time = 0;
  windAt = Infinity;

  get chapter() {
    let index = 0;
    while (index + 1 < chapters.length && this.time >= chapters[index + 1].start) index++;
    return index;
  }

  get waiting() {
    return this.time >= 26 && this.time < 29 && this.windAt === Infinity;
  }

  seek(index: number) {
    this.time = chapters[Math.max(0, Math.min(chapters.length - 1, Math.floor(index)))].start;
    this.windAt = Infinity;
  }

  breeze() {
    if (!this.waiting) return false;
    this.windAt = this.time;
    return true;
  }

  tick(seconds: number, play: (cue: CutsceneCue) => void) {
    const previous = this.time;
    this.time = Math.min(endTime, previous + seconds);
    for (const [at, cue] of cues) if (previous < at && this.time >= at) play(cue);
    // Keep the score on the same edit even if the player answers immediately.
    if (previous < 29 && this.time >= 29 && this.windAt === Infinity) {
      this.windAt = 29;
      play('breeze');
    }
  }
}
