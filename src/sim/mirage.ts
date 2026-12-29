import Matter from 'matter-js';
import { CAT, GARY, MIRAGE, POWERS, SOLAR_PRISM, SYNERGY, TICK_MS } from './config';
import { QuicksandPit, RollingBoulder, RotatingSlab, SolarPrism, rayAabb, rayCircle, rayObb, raySegment } from './hazards';
import { mirage, type MirageDecoyDef, type ReflectingMirrorDef } from './levels/mt-mirage';
import { CAUSES, LINES } from './lines';
import type { Sim, SimEvent } from './sim';

/** Oriented box occluder exposed to SolarPrism.computeBeam() for real physical beam clipping. */
export interface MirageSolarOccluder {
  readonly cx: number;
  readonly cy: number;
  readonly angle: number;
  readonly halfW: number;
  readonly halfH: number;
  readonly byPower: boolean;
  readonly wheel?: boolean;
}

export type MirageDebrisKind = 'sand' | 'sandstone' | 'lapis' | 'bronze' | 'sparkle' | 'crystal';

export interface MirageDebris {
  active: boolean;
  kind: MirageDebrisKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
  age: number;
  life: number;
}

export interface MirageDecoyState {
  readonly def: MirageDecoyDef;
  state: 'active' | 'gone';
  poppedAt: number;
  baitedAt: number;
  shimmer: number;
}

export interface ObeliskState {
  state: 'upright' | 'falling' | 'bridged';
  /** Angle in radians from upright vertical (0 = straight up, PI/2 = flat rightward bridge). */
  angle: number;
  fallStartedAt: number;
  readonly bridgeBody: Matter.Body;
}

export interface SunBaffleState {
  state: 'open' | 'shaded';
  /** Angle in radians (PI/2 = vertical/open, 0 = horizontal Eclipse canopy). */
  angle: number;
  shadedUntil: number;
  frozen: boolean;
}

export interface HourglassState {
  /** 0 = stopped/clamped/frozen, 1 = full live pouring sand stream. */
  flow: number;
  clampedUntil: number;
  gustBendUntil: number;
  gustBendDir: -1 | 0 | 1;
  frozen: boolean;
  pillarDeflected: boolean;
  /** Bottom Y reached by the live pouring sand stream (clipped by Earth pillars or terrain). */
  streamBottomY: number;
  /** Horizontal offset (px) at the bottom of the sand stream when bent by Gust. */
  streamBendX: number;
  /** Last time Gary barked while standing in the sand stream. */
  lastBarkAt: number;
  /** Current top-bulb sand fraction (0.25..0.85) cycling smoothly for visual life. */
  topBulbFill: number;
  /** 0..1 burial progress while Gary stands pinned directly beneath the active sand cascade. */
  bury: number;
}

export interface ReflectingMirrorState {
  readonly def: ReflectingMirrorDef;
  state: 'rest' | 'aligned';
  /** Current mirror surface angle (radians) interpolated smoothly between rest and aligned. */
  surfaceAngle: number;
  lockedUntil: number;
  frozen: boolean;
  /** True when the linked SolarPrism beam reaches this mirror face unoccluded. */
  receivingBeam: boolean;
  /** True when the reflected beam is actively firing (either hazard sweep or crystal lock). */
  reflectActive: boolean;
  /** Origin of reflected beam (the exact prism hit point on the mirror face). */
  beamOriginX: number;
  beamOriginY: number;
  /** Direction angle (radians) of the reflected beam. */
  beamAngle: number;
  /** Clipped end point of the reflected beam. */
  beamEndX: number;
  beamEndY: number;
  beamLength: number;
  occludedByPower: boolean;
  /** True when aligned and receiving light, charging the overhead Sun-Crystal & Super-Updraft! */
  crystalCharged: boolean;
  /** Remaining super-updraft grace (ms timestamp) so brief prism swings keep the lift smooth. */
  updraftActiveUntil: number;
  lastEclipseAt: number;
}

export interface EclipseWheelState {
  angle: number;
  frozen: boolean;
  clippingPrism: boolean;
}

const DEBRIS_COUNT = 72;

/**
 * Pure 60 Hz deterministic director for Mt. Mirage (CASE #005):
 * - Act 1: Shimmering Mirage Oasis + Tipping Lapis Obelisk bridge + Swiveling Bronze Sun-Baffle
 * - Act 2: Cut-Away Sun-Clock Temple housing the Colossal Pouring Hourglass + Hall of Reflecting Mirrors (#1)
 * - Act 3: Great Pyramid exterior clockwork, Mirage Fake Sun, Colossal Rotating Eclipse Wheel,
 *          and Grand Capstone Mirror (#2) Sun-Dial Alignment climax!
 *
 * Every set piece works cleanly with all 6 powers (Gust, Chrono, Nimbus, Earth, Sky Boulder, Halo Tether).
 */
export class MirageRun {
  readonly mirages: MirageDecoyState[] = [];
  readonly obelisk: ObeliskState;
  readonly sunBaffle: SunBaffleState;
  readonly hourglass: HourglassState;
  readonly mirrors: ReflectingMirrorState[] = [];
  readonly eclipseWheel: EclipseWheelState;
  readonly debris: MirageDebris[] = [];

  private emittingSelf = false;
  private debrisCursor = 0;
  private lastHighRoadBoostAt = -1e9;

  constructor(private readonly sim: Sim) {
    for (const def of mirage.mirages) {
      this.mirages.push({ def, state: 'active', poppedAt: -1e9, baitedAt: -1e9, shimmer: 1 });
    }

    const ob = mirage.obelisk;
    const bridgeW = ob.bridgeX2 - ob.bridgeX1;
    const bridgeBody = Matter.Bodies.rectangle(
      (ob.bridgeX1 + ob.bridgeX2) * 0.5,
      ob.bridgeY + 12,
      bridgeW,
      24,
      {
        isStatic: true,
        friction: 0.78,
        label: 'ground',
        collisionFilter: { category: CAT.default, mask: 0, group: 0 },
      },
    );
    Matter.Composite.add(sim.world, bridgeBody);
    this.obelisk = {
      state: 'upright',
      angle: 0.1,
      fallStartedAt: -1e9,
      bridgeBody,
    };

    this.sunBaffle = {
      state: 'open',
      angle: Math.PI * 0.48,
      shadedUntil: -1e9,
      frozen: false,
    };

    this.hourglass = {
      flow: 1,
      clampedUntil: -1e9,
      gustBendUntil: -1e9,
      gustBendDir: 0,
      frozen: false,
      pillarDeflected: false,
      streamBottomY: mirage.hourglass.floorY,
      streamBendX: 0,
      lastBarkAt: -1e9,
      topBulbFill: 0.72,
      bury: 0,
    };

    for (const def of mirage.mirrors) {
      this.mirrors.push({
        def,
        state: 'rest',
        surfaceAngle: def.restSurfaceAngle,
        lockedUntil: -1e9,
        frozen: false,
        receivingBeam: false,
        reflectActive: false,
        beamOriginX: def.x,
        beamOriginY: def.y,
        beamAngle: def.restReflectAngle,
        beamEndX: def.x,
        beamEndY: def.y,
        beamLength: 0,
        occludedByPower: false,
        crystalCharged: false,
        updraftActiveUntil: -1e9,
        lastEclipseAt: -1e9,
      });
    }

    this.eclipseWheel = {
      angle: 0,
      frozen: false,
      clippingPrism: false,
    };

    for (let i = 0; i < DEBRIS_COUNT; i++) {
      this.debris.push({
        active: false,
        kind: 'sand',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: 0,
        spin: 0,
        size: 6,
        age: 0,
        life: 600,
      });
    }
  }

  /** True while either Gary is inside the Cut-Away Sun-Clock Temple's main optical chambers (for camera framing). */
  get templeGallery(): boolean {
    return this.sim.garys.some((g) => (g.x >= 4750 && g.x <= 5620) || (g.x >= 6480 && g.x <= 7320));
  }

  /** True during the Great Pyramid Sun-Dial Alignment climax (for heroic camera pullback). */
  get climax(): boolean {
    return this.sim.garys.some((g) => g.x >= 10040 && g.x <= 11880);
  }

  /** Compact, loadout-aware top-right pill cue (kept <= 24 chars so HUD never collides at 1280x720). */
  get guidance(): string {
    const alive = this.sim.garys.filter((gr) => gr.alive);
    if (alive.length === 0 || this.sim.won) return '';
    const g = alive.reduce((best, cur) => (cur.x > best.x ? cur : best), alive[0]);
    const x = g.x;
    const p = this.sim.powers;

    // 1. Mirage Oasis & Tipping Obelisk
    if (x >= 1650 && x <= 2460 && this.obelisk.state === 'upright') {
      if (p.has('chrono')) return 'Freeze / Topple Obelisk';
      if (p.has('boulder')) return 'Drop / Topple Obelisk';
      if (p.has('tether')) return 'Pull / Topple Obelisk';
      if (p.has('earth')) return 'Topple Obelisk / Earth';
      return 'Gust Obelisk → Bridge';
    }

    // 2. Swiveling Bronze Sun-Baffle
    if (x >= 2740 && x <= 3380 && this.sunBaffle.state === 'open') {
      if (p.has('chrono')) return 'Flip Baffle / Chrono';
      if (p.has('earth')) return 'Flip Baffle / Earth';
      return 'Flip Bronze Sun-Baffle';
    }

    // 3. Colossal Hourglass Cistern
    if (x >= 4740 && x <= 5480) {
      if (this.hourglass.frozen) return 'Hourglass Frozen!';
      if (this.sim.now < this.hourglass.clampedUntil) return 'Hourglass Clamped!';
      if (p.has('chrono')) return 'Chrono / Clamp Sand';
      if (p.has('boulder')) return 'Clamp Lever / Gust Sand';
      if (p.has('earth')) return 'Earth / Gust Sandfall';
      return 'Clamp / Gust Sandfall';
    }

    // 4. Hall of Reflecting Mirrors (#1)
    const templeMirror = this.mirrors[0];
    if (x >= 6440 && x <= 7360) {
      if (
        (templeMirror.crystalCharged || this.sim.now < templeMirror.updraftActiveUntil) &&
        x <= templeMirror.def.updraftX + 90
      ) {
        return '↑ Ride Super-Updraft!';
      }
      if (p.has('chrono')) return 'Align Mirror / Chrono';
      return 'Align Temple Mirror';
    }

    // 5. Great Sun-Dial Alignment Climax (Eclipse Wheel & Capstone Mirror #2)
    const capMirror = this.mirrors[1];
    if (x >= 10120 && x <= 10940) {
      if (p.has('chrono')) return 'Chrono / Surf Eclipse';
      return 'Surf Eclipse Shadow';
    }
    if (x > 10940 && x <= 11780) {
      if (
        (capMirror.crystalCharged || this.sim.now < capMirror.updraftActiveUntil) &&
        x <= capMirror.def.updraftX + 90
      ) {
        return '↑ Ride Crown Updraft!';
      }
      if (p.has('chrono')) return 'Align Mirror / Chrono';
      return 'Align Capstone Mirror';
    }

    return '';
  }

  /** Never place a checkpoint inside Mirage Quicksand, Pendulum swing arcs, Hourglass spout, or Capstone laser zone. */
  unsafeCheckpoint(x: number): boolean {
    const ob = mirage.obelisk;
    if (x >= ob.bridgeX1 - 30 && x <= ob.bridgeX2 + 30 && this.obelisk.state !== 'bridged') return true;
    const hg = mirage.hourglass;
    if (Math.abs(x - hg.spoutX) <= 85) return true;
    // Never allow a checkpoint inside Dust Devil #3 or either giant Sun-Dial Pendulum's swing reach (prevents spawn-kill loops).
    if (x >= 5840 && x <= 6440) return true;
    if (x >= 8940 && x <= 9240) return true;
    if (x >= 9380 && x <= 9980) return true;
    if (x >= 11180 && x <= 11680) return true;
    return false;
  }

  /**
   * Real physical OBB occluders queried by `SolarPrism.computeBeam()` every tick:
   * - Swiveling Bronze Sun-Baffle (clips Prism #1 when horizontal/shaded -> genuine ECLIPSE!)
   * - Reflecting Temple Mirrors #1 & #2 (terminate primary prism beam cleanly on the mirror glass)
   * - Colossal Rotating Eclipse Wheel outer shade vanes (rhythmically clip Prism #4 -> moving shadow pocket!)
   */
  solarOccluders(): readonly MirageSolarOccluder[] {
    const out: MirageSolarOccluder[] = [];

    // 1) Swiveling Bronze Sun-Baffle (only clips wide beam when tilted into shaded horizontal canopy).
    const bDef = mirage.sunBaffle;
    if (this.sunBaffle.state === 'shaded' || Math.abs(Math.cos(this.sunBaffle.angle)) > 0.45) {
      out.push({
        cx: bDef.x,
        cy: bDef.y,
        angle: this.sunBaffle.angle,
        halfW: bDef.width * 0.5,
        halfH: bDef.thickness * 0.5,
        byPower: this.sunBaffle.state === 'shaded' || this.sunBaffle.frozen,
      });
    }

    // 2) Reflecting Mirrors #1 & #2 — physically intercept their source Solar Prism beam right on the mirror plane!
    for (const m of this.mirrors) {
      out.push({
        cx: m.def.x,
        cy: m.def.y,
        angle: m.surfaceAngle,
        halfW: m.def.halfLen,
        halfH: 10,
        byPower: m.state === 'aligned' || m.frozen,
      });
    }

    return out.concat(this.wheelOccluders());
  }

  /** The recessed circular guide is open. Only the moving shields cast shade. */
  private wheelOccluders(): MirageSolarOccluder[] {
    const out: MirageSolarOccluder[] = [];
    const ew = mirage.eclipseWheel;
    const slabs = this.sim.hazardsOf(RotatingSlab);
    const slab = slabs[ew.slabIndex];
    const wheelAngle = slab ? slab.angle : this.eclipseWheel.angle;
    const wheelFrozen = slab ? slab.frozen : this.eclipseWheel.frozen;
    const axle = { cx: ew.pivotX, cy: ew.pivotY, wheel: true, byPower: wheelFrozen };
    out.push({ ...axle, angle: wheelAngle, halfW: ew.hubSize / 2, halfH: ew.hubSize / 2 });
    out.push({ ...axle, angle: wheelAngle + Math.PI / 2, halfW: ew.spokeLength / 2, halfH: ew.spokeThickness / 2 });
    for (const sign of [-1, 1] as const) {
      const a = wheelAngle + (sign > 0 ? 0 : Math.PI);
      const vx = ew.pivotX + Math.cos(a) * ew.outerRadius;
      const vy = ew.pivotY + Math.sin(a) * ew.outerRadius;
      out.push({
        cx: vx,
        cy: vy,
        angle: a + Math.PI * 0.5,
        halfW: ew.vaneWidth / 2,
        halfH: ew.vaneThickness / 2,
        wheel: true,
        byPower: wheelFrozen,
      });
    }

    return out;
  }

  private emitDebris(
    x: number,
    y: number,
    count: number,
    kind: MirageDebrisKind,
    spreadVx: number,
    baseVy: number,
    minSize: number,
    maxSize: number,
    lifeMs: number,
  ) {
    for (let i = 0; i < count; i++) {
      const d = this.debris[this.debrisCursor];
      this.debrisCursor = (this.debrisCursor + 1) % DEBRIS_COUNT;
      d.active = true;
      d.kind = kind;
      d.x = x + (this.sim.random() - 0.5) * 26;
      d.y = y + (this.sim.random() - 0.5) * 20;
      d.vx = (this.sim.random() - 0.5) * spreadVx * 2;
      d.vy = baseVy - this.sim.random() * Math.abs(baseVy) * 0.7;
      d.angle = this.sim.random() * Math.PI * 2;
      d.spin = (this.sim.random() - 0.5) * 0.28;
      d.size = minSize + this.sim.random() * (maxSize - minSize);
      d.age = 0;
      d.life = lifeMs * (0.72 + this.sim.random() * 0.45);
    }
  }

  private readonly hourglassBuryBySlot: Record<1 | 2, number> = { 1: 0, 2: 0 };

  private popMirage(m: MirageDecoyState, now: number, byGary: boolean, refund = false, triggerGary?: Sim['gary']) {
    if (m.state === 'gone') return;
    m.state = 'gone';
    m.poppedAt = now;
    m.shimmer = 0;
    this.emitDebris(m.def.x, m.def.y - 24, 16, 'sparkle', 5.2, -4.6, 5, 13, 860);
    this.emitDebris(m.def.x, m.def.y - 10, 8, 'sand', 3.4, -2.6, 4, 9, 680);
    const speaker = triggerGary ?? this.sim.gary;
    if (byGary && speaker.alive) {
      speaker.say(speaker.line(LINES.miragePop), 1300, 'aww');
    } else if (!byGary && refund) {
      const amt = this.sim.powers.refund(5);
      if (amt > 0) this.sim.message(`Mirage Dispelled! +${amt} Faith`, 1300);
    }
  }

  private triggerObelisk(now: number, refund: boolean) {
    if (this.obelisk.state !== 'upright') return;
    this.obelisk.state = 'falling';
    this.obelisk.fallStartedAt = now;
    const ob = mirage.obelisk;
    this.emitDebris(ob.x, ob.groundY - 120, 12, 'sandstone', 4.2, -4.0, 7, 15, 920);
    this.emitDebris(ob.x, ob.groundY - 160, 8, 'lapis', 4.6, -4.8, 5, 11, 880);
    // Toppling the obelisk immediately dispels the Oasis Mirage over Quicksand #1!
    const oasis = this.mirages[0];
    if (oasis && oasis.state === 'active') this.popMirage(oasis, now, false);
    if (refund) {
      const amt = this.sim.powers.refund(MIRAGE.actionFaithRefund);
      if (amt > 0) this.sim.message(`Obelisk Bridge! +${amt} Faith`, 1600);
    }
  }

  private flipSunBaffle(now: number, refund: boolean) {
    const wasOpen = this.sunBaffle.state === 'open';
    this.sunBaffle.state = 'shaded';
    this.sunBaffle.shadedUntil = Math.max(this.sunBaffle.shadedUntil, now + MIRAGE.baffleShadeMs);
    const bDef = mirage.sunBaffle;
    this.emitDebris(bDef.x, bDef.y, 10, 'bronze', 4.2, -3.5, 5, 11, 720);
    this.emitDebris(bDef.x, bDef.y, 8, 'lapis', 3.8, -3.2, 4, 10, 700);
    if (wasOpen && refund) {
      const amt = this.sim.powers.refund(Math.round(MIRAGE.actionFaithRefund * 0.75));
      if (amt > 0) this.sim.message(`Sun-Baffle Shaded! +${amt} Faith`, 1500);
    }
  }

  private clampHourglass(now: number, refund: boolean) {
    const wasFlowing = now >= this.hourglass.clampedUntil;
    this.hourglass.clampedUntil = Math.max(this.hourglass.clampedUntil, now + MIRAGE.hourglassClampMs);
    const hg = mirage.hourglass;
    this.emitDebris(hg.leverX, hg.leverY, 12, 'bronze', 4.8, -4.2, 5, 12, 820);
    this.emitDebris(hg.spoutX, hg.spoutY + 24, 12, 'sand', 4.0, -2.5, 5, 11, 780);
    if (!this.emittingSelf) {
      this.emittingSelf = true;
      this.sim.emit({ type: 'boulderSmash', x: hg.leverX, y: hg.leverY, r: 20 });
      this.emittingSelf = false;
    }
    if (wasFlowing && refund) {
      const amt = this.sim.powers.refund(MIRAGE.actionFaithRefund);
      if (amt > 0) this.sim.message(`Hourglass Clamped! +${amt} Faith`, 1600);
    }
  }

  private alignMirror(m: ReflectingMirrorState, now: number, refund: boolean) {
    const wasRest = m.state !== 'aligned';
    m.state = 'aligned';
    m.lockedUntil = Math.max(m.lockedUntil, now + MIRAGE.mirrorLockMs);
    this.emitDebris(m.def.x, m.def.y, 12, 'crystal', 5.0, -4.8, 5, 12, 860);
    this.emitDebris(m.def.x, m.def.y, 8, 'lapis', 4.2, -3.8, 5, 11, 800);
    if (wasRest) {
      const near = this.sim.garys.find((gr) => gr.alive && Math.abs(gr.x - m.def.x) < 460);
      if (near) {
        near.say(near.line(LINES.mirrorLock), 1200, 'thanks');
      }
      if (refund) {
        const bonus = m.def.id === 'capstone' ? Math.round(MIRAGE.actionFaithRefund * 1.25) : MIRAGE.actionFaithRefund;
        const amt = this.sim.powers.refund(bonus);
        const label = m.def.id === 'capstone' ? 'Sun-Dial Aligned!' : 'Sun-Crystal Charged!';
        if (amt > 0) this.sim.message(`${label} +${amt} Faith`, 1800);
      }
    }
  }

  /** Handle player Gust drags interacting with Obelisk, Mirages, Sun-Baffle, Hourglass, and Mirrors. */
  gust(x: number, y: number, dx: number, dy: number, strength: number) {
    const now = this.sim.now;
    const tipX = x + dx * 85;
    const tipY = y + dy * 85;

    // 1. Pop any Mirage brushed by wind!
    for (const m of this.mirages) {
      if (m.state !== 'active') continue;
      if (
        Math.hypot(x - m.def.x, y - m.def.y) <= m.def.radius + 95 ||
        Math.hypot(tipX - m.def.x, tipY - m.def.y) <= m.def.radius + 95
      ) {
        this.popMirage(m, now, false, true);
      }
    }

    // 2. Topple the Leaning Lapis Obelisk with a rightward Gust!
    const ob = mirage.obelisk;
    if (this.obelisk.state === 'upright' && dx > 0.15 && strength >= 2.2) {
      const obMidY = ob.groundY - ob.length * 0.48;
      const d = Math.min(Math.hypot(x - ob.x, y - obMidY), Math.hypot(tipX - ob.x, tipY - obMidY));
      if (d <= MIRAGE.obeliskTriggerRadius + 80) {
        this.triggerObelisk(now, true);
      }
    }

    // 3. Spin the Bronze Sun-Baffle flat with Gust!
    const bDef = mirage.sunBaffle;
    if (Math.min(Math.hypot(x - bDef.x, y - bDef.y), Math.hypot(tipX - bDef.x, tipY - bDef.y)) <= MIRAGE.baffleHitRadius + 50) {
      this.flipSunBaffle(now, true);
    }

    // 4. Hourglass: Gust either bends the falling sand stream sideways OR clamps the upper Tilt-Lever!
    const hg = mirage.hourglass;
    const streamMidY = (hg.spoutY + hg.floorY) * 0.5;
    const dLever = Math.min(Math.hypot(x - hg.leverX, y - hg.leverY), Math.hypot(tipX - hg.leverX, tipY - hg.leverY));
    const startedOnStream = Math.abs(x - hg.spoutX) <= 105 && y >= hg.spoutY + 60 && y <= hg.floorY + 30;
    if (!startedOnStream && dLever <= 86 && strength >= 3.2) {
      this.clampHourglass(now, true);
    } else {
      const nearStream =
        (Math.abs(x - hg.spoutX) <= 135 && y >= hg.spoutY - 30 && y <= hg.floorY + 30) ||
        Math.hypot(tipX - hg.spoutX, tipY - streamMidY) <= 145;
      if (nearStream && Math.abs(dx) >= 0.2) {
        this.hourglass.gustBendDir = dx >= 0 ? 1 : -1;
        this.hourglass.gustBendUntil = now + MIRAGE.hourglassGustBendMs;
        this.emitDebris(hg.spoutX + this.hourglass.gustBendDir * 35, streamMidY, 10, 'sand', 5.5, -2.2, 4, 10, 620);
      } else if (dLever <= MIRAGE.hourglassLeverRadius && strength >= 3.2) {
        this.clampHourglass(now, true);
      }
    }

    // 5. Tilt Reflecting Mirrors #1 & #2 skyward into their Sun-Crystals!
    for (const m of this.mirrors) {
      const d = Math.min(Math.hypot(x - m.def.x, y - m.def.y), Math.hypot(tipX - m.def.x, tipY - m.def.y));
      if (d <= MIRAGE.mirrorHitRadius + 55) {
        this.alignMirror(m, now, true);
      }
    }
  }

  /** React to Sky Boulders, Halo Tether, Chrono, Nimbus, and Earth events. */
  onEvent(event: SimEvent) {
    if (this.emittingSelf) return;
    const now = this.sim.now;

    if (
      event.type === 'boulderLanded' ||
      event.type === 'boulderSmash' ||
      event.type === 'tetherSpawn' ||
      event.type === 'tetherLatch' ||
      event.type === 'chronoSpawn' ||
      event.type === 'nimbusSpawn' ||
      event.type === 'pillar'
    ) {
      const ex = event.x;
      const ey = event.y;

      // Any power pop dispels a shimmering Mirage right nearby.
      for (const m of this.mirages) {
        if (m.state === 'active' && Math.hypot(ex - m.def.x, ey - m.def.y) <= m.def.radius + 70) {
          this.popMirage(m, now, false, true);
        }
      }

      // Sky Boulder impact or Halo Tether pull triggers Obelisk, Sun-Baffle, Hourglass Lever, & Reflecting Mirrors.
      if (event.type === 'boulderLanded' || event.type === 'boulderSmash' || event.type === 'tetherSpawn') {
        const ob = mirage.obelisk;
        if (
          this.obelisk.state === 'upright' &&
          Math.abs(ex - ob.x) <= MIRAGE.obeliskTriggerRadius + 40 &&
          ey >= ob.groundY - ob.length - 50 &&
          ey <= ob.groundY + 45
        ) {
          this.triggerObelisk(now, true);
        }

        const bDef = mirage.sunBaffle;
        if (Math.hypot(ex - bDef.x, ey - bDef.y) <= MIRAGE.baffleHitRadius + 45) {
          this.flipSunBaffle(now, true);
        }

        const hg = mirage.hourglass;
        if (Math.hypot(ex - hg.leverX, ey - hg.leverY) <= MIRAGE.hourglassLeverRadius + 45) {
          this.clampHourglass(now, true);
        }

        for (const m of this.mirrors) {
          if (Math.hypot(ex - m.def.x, ey - m.def.y) <= MIRAGE.mirrorHitRadius + 45) {
            this.alignMirror(m, now, true);
          }
        }
      }
    }
  }

  /** Raycast a live reflected mirror beam against terrain, platforms, pillars, rotating slabs, and boulders. */
  private castReflectedBeam(
    ox: number,
    oy: number,
    angle: number,
    maxRange: number,
  ): { endX: number; endY: number; length: number; occludedByPower: boolean } {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const minT = 18;
    let bestT = maxRange;
    let byPower = false;

    const consider = (t: number, powerOccluder: boolean) => {
      if (t >= minT && t < bestT) {
        bestT = t;
        byPower = powerOccluder;
      }
    };

    const surf = this.sim.terrain.surface;
    for (let i = 0; i < surf.length - 1; i++) {
      const a = surf[i];
      const b = surf[i + 1];
      consider(raySegment(ox, oy, dx, dy, a.x, a.y, b.x, b.y), false);
    }

    for (const p of this.sim.terrain.platforms) {
      consider(rayAabb(ox, oy, dx, dy, p.x1, p.y, p.x2, p.y + (p.thickness ?? 18)), false);
    }

    for (const p of this.sim.powers.pillars) {
      if (p.phase === 'windup' || p.h < 10) continue;
      const hw = POWERS.earth.width * 0.5;
      consider(rayAabb(ox, oy, dx, dy, p.x - hw, p.baseY - p.h, p.x + hw, p.baseY), true);
    }

    for (const h of this.sim.hazards) {
      if (h.removed) continue;
      if (h.kind === 'rotatingSlab') {
        const rs = h as RotatingSlab;
        consider(rayObb(ox, oy, dx, dy, rs.pivotX, rs.pivotY, rs.angle, rs.length * 0.5, rs.thickness * 0.5, SOLAR_PRISM.beamHalfWidth), rs.frozen);
      } else if (h.kind === 'boulder') {
        const rb = h as RollingBoulder;
        const frozen = this.sim.powers.isBodyChronoFrozen(rb.body);
        consider(rayCircle(ox, oy, dx, dy, rb.body.position.x, rb.body.position.y, rb.radius + 2), rb.godMade || frozen);
      }
    }

    for (const o of this.wheelOccluders()) {
      consider(rayObb(ox, oy, dx, dy, o.cx, o.cy, o.angle, o.halfW, o.halfH, SOLAR_PRISM.beamHalfWidth), o.byPower);
    }

    return {
      endX: ox + dx * bestT,
      endY: oy + dy * bestT,
      length: bestT,
      occludedByPower: byPower && bestT < maxRange - 1,
    };
  }

  tick() {
    const now = this.sim.now;
    const g = this.sim.gary;
    const prisms = this.sim.hazardsOf(SolarPrism);
    const slabs = this.sim.hazardsOf(RotatingSlab);

    // Check live falling Sky Boulders colliding mid-air with elevated Baffle, Hourglass Lever, Obelisk, or Mirrors!
    const consumeSkyBoulder = (rb: RollingBoulder, sx: number, sy: number) => {
      rb.removed = true;
      this.sim.afterStep(() => Matter.Composite.remove(this.sim.world, rb.body));
      this.emitDebris(sx, sy, 10, 'sandstone', 4.6, -3.8, 5, 11, 760);
      if (!this.emittingSelf) {
        this.emittingSelf = true;
        this.sim.emit({ type: 'boulderSmash', x: sx, y: sy, r: rb.radius });
        this.emittingSelf = false;
      }
    };
    for (const h of this.sim.hazards) {
      if (h.removed || h.kind !== 'boulder') continue;
      const rb = h as RollingBoulder;
      if (!rb.godMade) continue;
      const bx = rb.body.position.x;
      const by = rb.body.position.y;

      const ob = mirage.obelisk;
      if (
        this.obelisk.state === 'upright' &&
        Math.abs(bx - ob.x) <= 78 &&
        by >= ob.groundY - ob.length &&
        by <= ob.groundY + 12
      ) {
        this.triggerObelisk(now, true);
        consumeSkyBoulder(rb, bx, by);
        continue;
      }
      const bDef = mirage.sunBaffle;
      if (Math.hypot(bx - bDef.x, by - bDef.y) <= bDef.width * 0.55 + rb.radius) {
        this.flipSunBaffle(now, true);
        consumeSkyBoulder(rb, bx, by);
        continue;
      }
      const hg = mirage.hourglass;
      if (Math.hypot(bx - hg.leverX, by - hg.leverY) <= 64 + rb.radius) {
        this.clampHourglass(now, true);
        consumeSkyBoulder(rb, bx, by);
        continue;
      }
      for (const m of this.mirrors) {
        if (Math.hypot(bx - m.def.x, by - m.def.y) <= m.def.halfLen + rb.radius + 12) {
          this.alignMirror(m, now, true);
          consumeSkyBoulder(rb, bx, by);
          break;
        }
      }
    }

    // 1. Update Shimmering Mirages
    for (const m of this.mirages) {
      if (m.state !== 'active') continue;
      m.shimmer = 0.78 + 0.22 * Math.sin(now * 0.008 + m.def.x * 0.01);
      for (const gr of this.sim.garys) {
        // Fake Shortcut Sun baits Gary into an eager leap toward it (and Pendulum #2) unless dispelled first!
        if (
          m.def.kind === 'fakeSun' &&
          gr.alive &&
          !this.sim.won &&
          !gr.inRespawnProtection(now) &&
          gr.grounded(now) &&
          now - m.baitedAt >= 3500 &&
          gr.x >= m.def.x - 155 &&
          gr.x <= m.def.x - 20 &&
          Math.abs(gr.y - m.def.y) <= 270
        ) {
          m.baitedAt = now;
          gr.say(gr.line(LINES.fakeSunBait), 1200, 'notice');
          Matter.Body.setVelocity(gr.body, { x: Math.max(gr.body.velocity.x, 4.1), y: -7.6 });
          gr.lastGroundAt = -1e9;
        }
        if (gr.alive && Math.hypot(gr.x - m.def.x, gr.y - (m.def.y - 26)) <= MIRAGE.miragePopDist) {
          this.popMirage(m, now, true, false, gr);
          break;
        }
      }
    }

    // 2. Update Tipping Lapis Obelisk
    const ob = mirage.obelisk;
    if (this.obelisk.state === 'falling') {
      const t = Math.min(1, (now - this.obelisk.fallStartedAt) / Math.max(200, MIRAGE.obeliskFallMs));
      const eased = t * t * (3 - 2 * t);
      this.obelisk.angle = 0.1 + eased * (Math.PI * 0.5 - 0.1);
      if (t >= 0.72 && this.obelisk.bridgeBody.collisionFilter.mask === 0) {
        this.obelisk.bridgeBody.collisionFilter.mask = 0xffffffff;
        const pit0 = this.sim.hazardsOf(QuicksandPit)[0];
        if (pit0) {
          pit0.externalSealed = true;
          for (const gr of this.sim.garys) {
            if (gr.target === pit0) gr.loseInterest(now, 'neat bridge!!', 1400, 'thanks');
          }
        }
        // If any Gary was partially sunk in Quicksand #1 when the obelisk slammed across, lift them cleanly onto the bridge!
        for (const gr of this.sim.garys) {
          if (gr.alive && gr.x >= ob.bridgeX1 - 16 && gr.x <= ob.bridgeX2 + 16 && gr.y + GARY.radius > ob.bridgeY - 4) {
            Matter.Body.setPosition(gr.body, { x: gr.x, y: ob.bridgeY - GARY.radius - 2 });
            Matter.Body.setVelocity(gr.body, { x: Math.max(gr.body.velocity.x, 1.8), y: -2.2 });
            gr.quicksandSink = 0;
            gr.ignoreImpactUntil = Math.max(gr.ignoreImpactUntil, now + 360);
          }
        }
      }
      if (t >= 1) {
        this.obelisk.state = 'bridged';
        this.obelisk.angle = Math.PI * 0.5;
        this.emitDebris((ob.bridgeX1 + ob.bridgeX2) * 0.5, ob.bridgeY, 14, 'sand', 6.2, -3.8, 6, 14, 880);
        this.emitDebris(ob.bridgeX2 - 40, ob.bridgeY, 10, 'sandstone', 4.8, -4.4, 6, 13, 860);
        if (!this.emittingSelf) {
          this.emittingSelf = true;
          this.sim.emit({ type: 'boulderLanded', x: (ob.bridgeX1 + ob.bridgeX2) * 0.5, y: ob.bridgeY, god: false });
          this.emittingSelf = false;
        }
      }
    }

    // 3. Update Swiveling Bronze Sun-Baffle
    const bDef = mirage.sunBaffle;
    this.sunBaffle.frozen = Boolean(this.sim.powers.isPointInChrono(bDef.x, bDef.y));
    if (this.sunBaffle.frozen) {
      if (this.sunBaffle.state === 'shaded') {
        this.sunBaffle.shadedUntil += TICK_MS;
      }
    } else if (this.sunBaffle.state === 'shaded' && now >= this.sunBaffle.shadedUntil) {
      this.sunBaffle.state = 'open';
    }
    const targetBaffleAngle = this.sunBaffle.state === 'shaded' ? 0 : Math.PI * 0.48;
    if (!this.sunBaffle.frozen) {
      this.sunBaffle.angle += (targetBaffleAngle - this.sunBaffle.angle) * 0.16;
    }

    // 4. Update Colossal Hourglass Cistern
    const hg = mirage.hourglass;
    const hgMidY = (hg.spoutY + hg.floorY) * 0.5;
    this.hourglass.frozen = Boolean(
      this.sim.powers.isPointInChrono(hg.spoutX, hg.spoutY + 40) ||
      this.sim.powers.isPointInChrono(hg.spoutX, hgMidY),
    );
    if (this.hourglass.frozen) {
      if (now < this.hourglass.clampedUntil) this.hourglass.clampedUntil += TICK_MS;
      if (now < this.hourglass.gustBendUntil) this.hourglass.gustBendUntil += TICK_MS;
    } else {
      this.hourglass.topBulbFill = 0.52 + 0.28 * Math.cos(now * 0.00055);
    }

    // Check if an active Earth pillar stands right beneath the spout to deflect/split the sand cascade.
    let pillarTopY: number | null = null;
    for (const p of this.sim.powers.pillars) {
      if (p.phase === 'windup' || p.h < 22) continue;
      if (Math.abs(p.x - hg.spoutX) <= POWERS.earth.width * 0.5 + hg.width * 0.55) {
        const topY = p.baseY - p.h;
        if (pillarTopY === null || topY < pillarTopY) pillarTopY = topY;
      }
    }
    this.hourglass.pillarDeflected = pillarTopY !== null;

    const clamped = now < this.hourglass.clampedUntil;
    const targetFlow = clamped || this.hourglass.frozen ? 0 : 1;
    this.hourglass.flow += (targetFlow - this.hourglass.flow) * 0.2;

    const bendActive = !clamped && !this.hourglass.frozen && now < this.hourglass.gustBendUntil;
    const targetBendX = bendActive ? this.hourglass.gustBendDir * 145 : 0;
    this.hourglass.streamBendX += (targetBendX - this.hourglass.streamBendX) * 0.18;
    this.hourglass.streamBottomY = pillarTopY !== null ? Math.max(hg.spoutY + 24, pillarTopY) : hg.floorY;

    // Live sand stream lures & pins each Gary independently in the pouring sandbox pile unless recently rescued!
    for (const gr of this.sim.garys) {
      const slot: 1 | 2 = gr === this.sim.gary2 ? 2 : 1;
      const recentlyRescued = now - gr.lastGodTouchAt < 380;
      const underSandfall =
        gr.alive &&
        !this.sim.won &&
        !gr.inRespawnProtection(now) &&
        !recentlyRescued &&
        this.hourglass.flow > 0.45 &&
        !this.hourglass.frozen &&
        !clamped &&
        !bendActive &&
        gr.y >= hg.spoutY + 18 &&
        gr.y <= this.hourglass.streamBottomY + 16 &&
        Math.abs(gr.x - hg.spoutX) <= hg.width * 0.85 + GARY.radius * 0.85;

      if (underSandfall) {
        gr.inQuicksand = true;
        gr.interruptPray(now);
        const centerVx = Math.max(-0.9, Math.min(0.9, (hg.spoutX - gr.x) * 0.09));
        const vy = Math.min(4.8, gr.body.velocity.y + MIRAGE.hourglassSandPush);
        Matter.Body.setVelocity(gr.body, { x: centerVx, y: vy });
        this.hourglassBuryBySlot[slot] = Math.min(1, this.hourglassBuryBySlot[slot] + TICK_MS / Math.max(1200, MIRAGE.hourglassBuryMs));
        gr.quicksandSink = Math.max(gr.quicksandSink, this.hourglassBuryBySlot[slot]);
        if (now - this.hourglass.lastBarkAt >= 2400) {
          this.hourglass.lastBarkAt = now;
          gr.say(gr.line(LINES.hourglassSand), 1200, 'babble');
        }
        if (Math.floor(now / 80) !== Math.floor((now - TICK_MS) / 80)) {
          this.emitDebris(gr.x, gr.y - 16, 2, 'sand', 2.6, -1.8, 4, 8, 480);
        }
        if (this.hourglassBuryBySlot[slot] >= 1) {
          this.hourglassBuryBySlot[slot] = 0;
          this.sim.killGary(gr.line(CAUSES.quicksunk), 'quicksunk', gr);
        }
      } else if (this.hourglassBuryBySlot[slot] > 0) {
        this.hourglassBuryBySlot[slot] = Math.max(0, this.hourglassBuryBySlot[slot] - TICK_MS / 550);
      }
    }
    this.hourglass.bury = Math.max(this.hourglassBuryBySlot[1], this.hourglassBuryBySlot[2]);

    // High-Road Solar Zeal Boost: navigating elevated sandstone decks rewards Gary with crisp speed & Zeal!
    for (const gr of this.sim.garys) {
      if (gr.alive && !this.sim.won && gr.grounded(now)) {
        const onUpperDeck = this.sim.terrain.platforms.some(
          (p) => gr.x >= p.x1 + 10 && gr.x <= p.x2 - 10 && Math.abs(gr.feetY - p.y) <= 18,
        );
        if (onUpperDeck) {
          if (gr.body.velocity.x < 4.5) {
            Matter.Body.setVelocity(gr.body, { x: Math.min(4.6, gr.body.velocity.x + 0.32), y: gr.body.velocity.y });
          }
          if (now - this.lastHighRoadBoostAt >= 1200) {
            this.lastHighRoadBoostAt = now;
            if (gr === g) this.sim.boostZeal(0.32);
            this.emitDebris(gr.x - 10, gr.feetY - 6, 4, 'crystal', 2.4, -2.2, 4, 8, 520);
          }
        }
      }
    }

    // 5. Update Live Raycast Reflecting Mirrors (#1 Temple, #2 Capstone)
    for (const m of this.mirrors) {
      const def = m.def;
      m.frozen = Boolean(this.sim.powers.isPointInChrono(def.x, def.y));
      if (m.frozen) {
        if (m.state === 'aligned') m.lockedUntil += TICK_MS;
      } else if (m.state === 'aligned' && now >= m.lockedUntil) {
        m.state = 'rest';
      }

      const targetAngle = m.state === 'aligned' ? def.alignedSurfaceAngle : def.restSurfaceAngle;
      if (!m.frozen) {
        m.surfaceAngle += (targetAngle - m.surfaceAngle) * 0.18;
      }

      // Check whether the linked SolarPrism's live ray reaches this mirror face unoccluded by other objects!
      const prism = prisms[def.prismIndex];
      const prismHitsMirror =
        Boolean(prism) &&
        !prism.removed &&
        prism.occluded &&
        Math.hypot(prism.beamEndX - def.x, prism.beamEndY - def.y) <= def.halfLen + 20;
      m.receivingBeam = prismHitsMirror;

      if (prismHitsMirror && prism) {
        m.beamOriginX = prism.beamEndX;
        m.beamOriginY = prism.beamEndY;
        m.reflectActive = true;

        if (m.state === 'aligned') {
          // Aimed straight into the overhead Lapis Sun-Crystal / Golden Capstone Sun-Lock!
          const toCrystalX = def.crystalX - m.beamOriginX;
          const toCrystalY = def.crystalY - m.beamOriginY;
          const distToCrystal = Math.hypot(toCrystalX, toCrystalY);
          m.beamAngle = Math.atan2(toCrystalY, toCrystalX);
          const cast = this.castReflectedBeam(m.beamOriginX, m.beamOriginY, m.beamAngle, distToCrystal);
          m.beamEndX = cast.endX;
          m.beamEndY = cast.endY;
          m.beamLength = cast.length;
          m.occludedByPower = cast.occludedByPower;
          m.crystalCharged = cast.length >= distToCrystal - 18;
          if (m.crystalCharged) {
            m.updraftActiveUntil = Math.max(m.updraftActiveUntil, now + 1800);
          }
        } else {
          // Rest pose: live sweeping reflected hazard beam coupled dynamically to prism sweep!
          const prismMid = (prism.def.minAngle + prism.def.maxAngle) * 0.5;
          const sweepDelta = (prism.angle - prismMid) * 0.85;
          m.beamAngle = def.restReflectAngle - sweepDelta;
          const cast = this.castReflectedBeam(m.beamOriginX, m.beamOriginY, m.beamAngle, def.restReflectRange);
          m.beamEndX = cast.endX;
          m.beamEndY = cast.endY;
          m.beamLength = cast.length;
          m.occludedByPower = cast.occludedByPower;
          m.crystalCharged = false;

          // Scorch every Gary fairly if they walk through the live reflected hazard beam (same crisp hit radius as SolarPrism!).
          for (const gr of this.sim.garys) {
            if (gr.alive && !this.sim.won && !gr.inRespawnProtection(now)) {
              const dist = gr.distToSegment(m.beamOriginX, m.beamOriginY, m.beamEndX, m.beamEndY);
              const hitR = SOLAR_PRISM.beamHalfWidth + GARY.radius * 0.9;
              if (dist <= hitR) {
                gr.inSolarBeam = true;
                gr.solarHeat = Math.min(1, gr.solarHeat + TICK_MS / Math.max(180, MIRAGE.mirrorScorchGraceMs));
                if (gr.solarHeat >= 1) {
                  if (!this.emittingSelf) {
                    this.emittingSelf = true;
                    this.sim.emit({ type: 'solarScorch', x: gr.x, y: gr.y });
                    this.emittingSelf = false;
                  }
                  this.sim.killGary(gr.line(CAUSES.solarPrism), 'scorched', gr);
                }
              } else if (m.occludedByPower && now - m.lastEclipseAt >= SOLAR_PRISM.eclipseCooldownMs) {
                const rdx = Math.cos(m.beamAngle);
                const rdy = Math.sin(m.beamAngle);
                const proj = (gr.x - m.beamOriginX) * rdx + (gr.y - m.beamOriginY) * rdy;
                const perp = Math.abs((gr.x - m.beamOriginX) * -rdy + (gr.y - m.beamOriginY) * rdx);
                if (proj > m.beamLength + 4 && proj <= def.restReflectRange && perp <= hitR + 22) {
                  m.lastEclipseAt = now;
                  const amt = this.sim.powers.refund(SYNERGY.eclipseRefund, gr === this.sim.gary2 ? 2 : 1);
                  if (gr === g) this.sim.boostZeal(SYNERGY.eclipseZeal);
                  if (!this.emittingSelf) {
                    this.emittingSelf = true;
                    this.sim.emit({ type: 'synergy', kind: 'eclipse', x: gr.x, y: gr.y, refund: amt });
                    this.emittingSelf = false;
                  }
                }
              }
            }
          }
        }
      } else {
        m.reflectActive = false;
        m.beamLength = 0;
        m.occludedByPower = false;
        m.crystalCharged = false;
      }

      // Apply the Crystal-Charged Golden Super-Updraft when active!
      if (!this.sim.won && now < m.updraftActiveUntil) {
        const groundY = this.sim.terrain.heightAt(def.updraftX);
        for (const gr of this.sim.garys) {
          if (
            gr.alive &&
            Math.abs(gr.x - def.updraftX) <= def.updraftWidth * 0.56 &&
            gr.y <= groundY + 12 &&
            gr.y >= groundY - def.updraftHeight
          ) {
            const vy = Math.max(-MIRAGE.mirrorUpdraftMaxVy, gr.body.velocity.y - MIRAGE.mirrorUpdraftLift);
            const vx = Math.max(gr.body.velocity.x, def.updraftForwardVx);
            Matter.Body.setVelocity(gr.body, { x: vx, y: vy });
            gr.ignoreImpactUntil = Math.max(gr.ignoreImpactUntil, now + 420);
            gr.lastGroundAt = -1e9;
            gr.lastGodTouchAt = now;
            gr.lastGodTouchKind = 'gust';
          }
        }
      }
    }

    // 6. Update Colossal Eclipse Wheel readout synced to RotatingSlab #4
    const ew = mirage.eclipseWheel;
    const wheelSlab = slabs[ew.slabIndex];
    if (wheelSlab) {
      this.eclipseWheel.angle = wheelSlab.angle;
      this.eclipseWheel.frozen = wheelSlab.frozen;
    }
    const prism4 = prisms[ew.prismIndex];
    this.eclipseWheel.clippingPrism =
      Boolean(prism4) &&
      prism4.shielded &&
      Math.hypot(prism4.beamEndX - ew.pivotX, prism4.beamEndY - ew.pivotY) <= ew.outerRadius + 42;

    // 7. Step typed 3D debris particles
    for (const d of this.debris) {
      if (!d.active) continue;
      d.age += TICK_MS;
      if (d.age >= d.life) {
        d.active = false;
        continue;
      }
      d.x += d.vx;
      d.y += d.vy;
      d.vy += d.kind === 'sparkle' || d.kind === 'crystal' ? 0.04 : 0.24;
      d.vx *= 0.985;
      d.angle += d.spin;
    }
  }

  /** Cleanly reset or pre-resolve set pieces for respawns and `?at=<x>` teleports. */
  reset(startX: number) {
    const ob = mirage.obelisk;
    const pit0 = this.sim.hazardsOf(QuicksandPit)[0];
    if (startX > ob.bridgeX2 + 40) {
      this.obelisk.state = 'bridged';
      this.obelisk.angle = Math.PI * 0.5;
      this.obelisk.bridgeBody.collisionFilter.mask = 0xffffffff;
      if (pit0) pit0.externalSealed = true;
    } else {
      this.obelisk.state = 'upright';
      this.obelisk.angle = 0.1;
      this.obelisk.fallStartedAt = -1e9;
      this.obelisk.bridgeBody.collisionFilter.mask = 0;
      if (pit0) pit0.externalSealed = false;
    }

    for (const m of this.mirages) {
      if (startX > m.def.x + m.def.radius) {
        m.state = 'gone';
        m.shimmer = 0;
        m.baitedAt = -1e9;
      } else {
        m.state = 'active';
        m.poppedAt = -1e9;
        m.baitedAt = -1e9;
        m.shimmer = 1;
      }
    }

    this.sunBaffle.state = 'open';
    this.sunBaffle.angle = Math.PI * 0.48;
    this.sunBaffle.shadedUntil = -1e9;
    this.sunBaffle.frozen = false;

    this.hourglass.flow = 1;
    this.hourglass.clampedUntil = -1e9;
    this.hourglass.gustBendUntil = -1e9;
    this.hourglass.gustBendDir = 0;
    this.hourglass.frozen = false;
    this.hourglass.pillarDeflected = false;
    this.hourglass.streamBottomY = mirage.hourglass.floorY;
    this.hourglass.streamBendX = 0;
    this.hourglass.lastBarkAt = -1e9;
    this.hourglass.bury = 0;
    this.hourglassBuryBySlot[1] = 0;
    this.hourglassBuryBySlot[2] = 0;
    this.lastHighRoadBoostAt = -1e9;

    for (const m of this.mirrors) {
      m.state = 'rest';
      m.surfaceAngle = m.def.restSurfaceAngle;
      m.lockedUntil = -1e9;
      m.frozen = false;
      m.receivingBeam = false;
      m.reflectActive = false;
      m.beamLength = 0;
      m.occludedByPower = false;
      m.crystalCharged = false;
      m.updraftActiveUntil = -1e9;
      m.lastEclipseAt = -1e9;
    }

    this.eclipseWheel.clippingPrism = false;
    for (const d of this.debris) d.active = false;
  }
}
