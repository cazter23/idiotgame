/** The gameplay mixer is suspended in menus, so short interface cues use their own clock. */
export class MenuAudio {
  private context?: AudioContext;
  private output?: GainNode;
  private volume = 0;

  setVolume(volume: number) {
    this.volume = volume;
    if (this.output) this.output.gain.value = volume;
  }

  play(cue: 'paper' | 'start' | 'stamp') {
    if (!this.volume || typeof AudioContext === 'undefined') return;
    try {
      const ctx = this.context ??= new AudioContext();
      if (!this.output) {
        this.output = ctx.createGain();
        this.output.gain.value = this.volume;
        this.output.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const note = (pitch: number, end: number, delay: number, duration: number) => {
        const at = now + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = cue === 'start' ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(pitch, at);
        osc.frequency.exponentialRampToValueAtTime(end, at + duration);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(cue === 'stamp' ? .32 : .11, at + .004);
        gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
        osc.connect(gain).connect(this.output!);
        osc.start(at);
        osc.stop(at + duration);
      };
      if (cue === 'start') {
        note(660, 660, 0, .22);
        note(988, 988, .075, .35);
      } else if (cue === 'stamp') {
        note(235, 54, .30, .16);
        note(940, 170, .30, .045);
      } else {
        note(620, 210, 0, .065);
      }
    } catch {
      // Audio can be unavailable or locked until a trusted gesture.
    }
  }
}
