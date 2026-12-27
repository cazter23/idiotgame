import type { Incident } from '../sim/citations';

export type Trick = 'tickle' | 'inspect' | 'boot' | 'mismatch' | 'pockets' | 'practice' | 'selfie'
  | 'wind' | 'pebble' | 'pillar' | 'set' | 'prayer' | 'fly' | 'handshake' | 'fall' | 'eclipse';

/** Ephemeral reactions shared by the title diorama and its Locker preview. */
export class TitleAntics {
  readonly discoveries = new Set<Incident>();
  trick: Trick | null = null;
  progress = 0;
  hatBackwards = false;
  recruits = 0;
  private duration = 1;
  private combo = '';
  private comboWindow = 0;
  armySeconds = 0;
  private circle = 0;
  private angle?: number;
  private circleTime = 0;

  play(trick: Trick, line: string, seconds = 2.2) {
    this.trick = trick;
    this.duration = seconds;
    this.progress = 0;
    this.line = line;
    this.flex = this.dizzy = 0;
  }

  private add(key: string) {
    this.combo = (this.comboWindow ? this.combo + key : key).slice(-6);
    this.comboWindow = 1.45;
    return this.combo;
  }

  landmark(key: 'G' | 'M') {
    const combo = this.add(key);
    if (combo.endsWith('GMGM')) this.play('handshake', 'we practiced this', 3);
    else if (combo.endsWith('MMM')) {
      this.recruits = Math.min(5, this.recruits + 1);
      this.armySeconds = 9;
      if (this.recruits === 5) {
        this.discoveries.add('army');
        this.line = 'we are mountain now';
      }
    }
  }

  lockerTap(key: 'hat' | 'belly' | 'boot') {
    if (key === 'boot') this.play('boot', 'still got two!!');
    else if (this.add(key[0]).endsWith(key[0].repeat(3))) {
      if (key === 'hat') this.play('inspect', 'which way is front?', 2.7);
      else this.play('tickle', 'HEHE STOP!!');
      this.combo = '';
    }
  }

  outfit(poor: boolean) {
    this.hatBackwards = false;
    if (this.trick === 'mismatch') return;
    if (this.add('S').endsWith('SSSSS')) {
      this.play('mismatch', 'too many shirts!!');
      this.combo = '';
    } else if (poor) this.play('pockets', 'i have a rock');
  }

  gust(y: number) {
    if (Math.abs(y) < 0.7) return;
    const combo = this.add(y > 0 ? 'U' : 'D');
    if (combo.endsWith('UUU')) this.play('fly', 'i saw everything', 3.6);
    if (combo.endsWith('DDD')) this.play('prayer', 'can i have new one', 3);
  }

  orbit(x: number, y: number) {
    const angle = Math.atan2(y, x);
    const radius = Math.hypot(x, y);
    if (!this.circleTime || radius < 0.25 || radius > 1.8) {
      this.angle = undefined;
      this.circle = 0;
    }
    if (this.angle !== undefined) {
      const delta = angle - this.angle;
      this.circle += Math.atan2(Math.sin(delta), Math.cos(delta));
      if (Math.abs(this.circle) >= Math.PI * 3.8) {
        this.play('fall', 'sky is broken', 2.8);
        this.circle = 0;
      }
    }
    this.angle = angle;
    this.circleTime = 0.45;
  }

  idle = 0;
  backwards = 0;
  photobomb = 0;
  dizzy = 0;
  flex = 0;
  reading = 0;
  sunTaps = 0;
  stolen = false;
  flight = 0;
  line = '';
  private sunTimeout = 0;
  private logoTaps = 0;
  private poses = 0;
  private turns = 0;
  private turnGap = 0;

  wake() {
    this.idle = 0;
    if (this.trick === 'practice' || this.trick === 'selfie') this.trick = null;
  }

  switchMenu() {
    this.wake();
    this.trick = null;
    this.hatBackwards = false;
    this.recruits = this.circleTime = this.comboWindow = 0;
    this.backwards = this.photobomb = this.dizzy = this.flex = this.reading = 0;
    this.poses = this.turns = this.logoTaps = this.sunTaps = 0;
    this.line = '';
  }

  turn(delta: number) {
    this.backwards = 0;
    if (Math.abs(Math.abs(delta) - Math.PI / 4) > 0.001) {
      this.turns = 0;
      return;
    }
    this.turns = (this.turnGap > 0 ? this.turns : 0) + Math.sign(delta);
    this.turnGap = 0.7;
    if (Math.abs(this.turns) >= 16) {
      this.turns = 0;
      this.dizzy = 2.8;
      this.discoveries.add('dizzy');
      this.flex = 0;
      this.line = 'which one is me';
    }
  }

  pose() {
    this.dizzy = this.flex = 0;
    this.poses = (this.poses + 1) % 5;
    if (this.poses === 0) {
      this.flex = 2.2;
      this.discoveries.add('flex');
      this.line = 'am strong';
    }
  }

  logo() {
    if (++this.logoTaps === 3) {
      this.logoTaps = 0;
      this.reading = 3;
      this.discoveries.add('logo');
    }
  }

  sun() {
    if (this.sunTaps >= 10) return;
    this.sunTimeout = 5;
    this.sunTaps++;
    if (this.sunTaps === 3) this.line = 'it saw me';
    if (this.sunTaps === 5) this.line = 'cool sun!!';
    if (this.sunTaps === 10) {
      this.line = 'where did friend go';
      this.discoveries.add('sun');
    }
  }

  steal(fromGust = true) {
    if (fromGust) this.discoveries.add('theft');
    this.stolen = true;
    this.flight = 0;
    this.line = 'thats my head clothes';
  }

  returnHat() {
    this.stolen = false;
    this.wake();
  }

  tick(dt: number, locker: boolean, yaw: number, tourist = false) {
    const before = this.idle;
    this.idle += dt;
    this.comboWindow = Math.max(0, this.comboWindow - dt);
    this.circleTime = Math.max(0, this.circleTime - dt);
    this.armySeconds = Math.max(0, this.armySeconds - dt);
    if (!this.armySeconds) this.recruits = 0;
    if (this.trick) {
      this.progress += dt / this.duration;
      if (this.progress >= 1) {
        if (this.trick === 'inspect') this.hatBackwards = !this.hatBackwards;
        this.trick = null;
      }
    }
    if (locker && !this.trick) {
      if (before < 30 && this.idle >= 30) this.play('practice', 'hey good looking', 5);
      if (tourist && before < 7 && this.idle >= 7) this.play('selfie', 'say mountain!!', 3);
    }
    if (!locker && before < 120 && this.idle >= 120) this.discoveries.add('sleep');
    this.turnGap = Math.max(0, this.turnGap - dt);
    this.sunTimeout = Math.max(0, this.sunTimeout - dt);
    if (this.sunTimeout <= 0) this.sunTaps = 0;
    this.dizzy = Math.max(0, this.dizzy - dt);
    this.flex = Math.max(0, this.flex - dt);
    if (this.reading > 2 && this.reading - dt <= 2) this.line = 'wait what';
    this.reading = Math.max(0, this.reading - dt);
    if (locker) {
      if (Math.cos(yaw) < -0.9 && !this.dizzy && !this.flex) {
        if (this.backwards < 2 && this.backwards + dt >= 2) this.line = 'you still there?';
        this.backwards += dt;
      }
      // Stay for the rest of this visit so the marmot can copy the next pose.
      if (this.idle >= 12 || this.stolen || this.photobomb > 0)
        this.photobomb = Math.min(1, this.photobomb + dt * 1.4);
    } else if (this.idle >= 300 && !this.stolen) {
      this.steal(false);
      this.line = '';
    }
    this.flight = Math.min(1, this.flight + dt * 1.6);
  }
}
