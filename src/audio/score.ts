import { MUSIC } from './config';

/** The walking theme and its offbeat chase part share a beat and chord progression. */
export class Score {
  private nextNote = 0;
  private step = 0;

  constructor(private context: AudioContext, private output: AudioNode) {}

  update(obsessed: boolean) {
    const { currentTime } = this.context;
    // A backgrounded tab can miss frames. Pick up the phrase without playing missed notes all at once.
    if (this.nextNote < currentTime) this.nextNote = currentTime + MUSIC.lead;
    const tempo = MUSIC.tempo[obsessed ? 1 : 0];
    const eighth = 60 / tempo / 2;
    while (this.nextNote < currentTime + MUSIC.lookahead) {
      const beat = Math.floor(this.step / 2);
      if (this.step % 2 === 0) {
        const melody = MUSIC.melody[beat];
        if (melody !== null) this.note(melody, 'sine', MUSIC.melodyGain, MUSIC.duration.melody);
        if (beat % 4 === 0) this.note(MUSIC.bass[beat / 4], 'triangle', MUSIC.bassGain, MUSIC.duration.bass);
      } else if (obsessed) {
        this.note(MUSIC.chase[beat], 'triangle', MUSIC.chaseGain, MUSIC.duration.chase);
      }
      this.step = (this.step + 1) % (MUSIC.melody.length * 2);
      this.nextNote += eighth;
    }
  }

  private note(midi: number, type: OscillatorType, gain: number, duration: number) {
    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    const envelope = this.context.createGain();
    const start = this.nextNote;
    const end = start + duration;
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(gain, start + MUSIC.attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(envelope).connect(this.output);
    oscillator.onended = () => envelope.disconnect();
    oscillator.start(start);
    oscillator.stop(end);
  }
}
