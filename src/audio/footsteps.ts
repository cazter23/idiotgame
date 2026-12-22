import { POWERS } from '../sim/config';
import type { Sim } from '../sim/sim';
import { EFFECTS } from './config';
import type { Clip } from './samples';
import type { SfxController } from './sfx';

export type FootstepSurface = 'grass' | 'wood' | 'stone' | 'ice';

const STEPS_GRASS: readonly Clip[] = ['stepGrass1', 'stepGrass2', 'stepGrass3'];
const STEPS_WOOD: readonly Clip[] = ['stepWood1', 'stepWood2', 'stepWood3'];
const STEPS_STONE: readonly Clip[] = ['stepStone1', 'stepStone2', 'stepStone3'];

/** Picks the walking surface from level biome ranges and terrain ice zones. */
export function footstepSurface(sim: Sim): FootstepSurface {
  const gx = sim.gary.x;
  for (const c of sim.level.chasms) {
    if (gx >= c.x1 - 8 && gx <= c.x2 + 8 && Math.abs(sim.gary.y - c.topY) < 42) return 'wood';
  }
  for (const p of sim.powers.pillars) {
    if (Math.abs(gx - p.x) <= POWERS.earth.width * 0.65 && p.h > 8) return 'stone';
  }
  if (sim.terrain.isIceAt(gx)) return 'ice';
  return gx >= sim.level.biomes.alpineX ? 'stone' : 'grass';
}

/** Tracks Gary's horizontal stride while grounded and fires surface-appropriate footsteps. */
export class FootstepTracker {
  private lastX = 0;
  private dist = 0;

  reset(x: number) {
    this.lastX = x;
    this.dist = 0;
  }

  update(sim: Sim, sfx: SfxController) {
    const g = sim.gary;
    const walking = g.alive && !g.inWater && g.grounded(sim.now) && (g.state === 'wander' || g.state === 'obsess');
    if (walking) {
      const stepDx = Math.abs(g.x - this.lastX);
      if (stepDx < 40) this.dist += stepDx;
      if (this.dist >= EFFECTS.footstepStridePx) {
        this.dist %= EFFECTS.footstepStridePx;
        const surface = footstepSurface(sim);
        const fast = g.state === 'obsess';
        const gain = EFFECTS.footstepGain * (fast ? 1.25 : 1);
        if (surface === 'ice') {
          // Pitch up and high-pass the stone step for a crisp icy crunch.
          sfx.cue(sfx.picker.pick('step-ice', STEPS_STONE), gain * 0.92, {
            rate: fast ? 1.3 : 1.18,
            jitter: 0.07,
            filter: { type: 'highpass', frequency: 1800 },
          });
        } else {
          const pool = surface === 'wood' ? STEPS_WOOD : surface === 'stone' ? STEPS_STONE : STEPS_GRASS;
          sfx.cue(sfx.picker.pick(`step-${surface}`, pool), gain, {
            rate: fast ? 1.12 : 1.0,
            jitter: 0.09,
          });
        }
      }
    } else {
      this.dist = 0;
    }
    this.lastX = g.x;
  }
}
