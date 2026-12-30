import { GARY, SKILL, SPRINT, SPRINT_REPLAY_MAX_INPUTS, TICK_MS } from './config';
import type { GameModeDriver, ModeCapabilities, ModeHost } from './game-mode';
import { resolveSprintSplits, type LevelDef, type SprintSplitDef } from './level';
import type { PowerKind } from './powers';
import type { GhostSample } from './sim-events';
import type { SprintReplayAction, SprintReplayInput, SprintReplayPayload } from './sprint-replay';
import type { WorldAction } from './world-rules';

export class SprintModeDriver implements GameModeDriver {
  readonly id = 'sprint';

  readonly sprintSplits: readonly SprintSplitDef[];
  readonly sprintSplitTimes: number[] = [];
  readonly sprintSegmentTimes: number[] = [];
  readonly ghostSamples: GhostSample[] = [];
  lastGhostSampleAt = 0;
  private nextSplitIndex = 0;
  private sprintWinTick: number | null = null;
  private readonly sprintReplayInputs: SprintReplayInput[] = [];
  private initialLoadout: readonly PowerKind[] = [];
  private replayCapture = false;
  private sprintReplayUnavailable = false;

  constructor(
    private readonly host: ModeHost,
    level: LevelDef,
    readonly capabilities: Readonly<ModeCapabilities>,
  ) {
    this.sprintSplits = resolveSprintSplits(level);
  }

  onStartAt(x: number): void {
    while (this.nextSplitIndex < this.sprintSplits.length && this.sprintSplits[this.nextSplitIndex].x <= x) {
      this.nextSplitIndex++;
    }
  }

  initializeReplay(isCustom: boolean): void {
    const sim = this.host.sim;
    this.replayCapture = sim.officialSprint && !isCustom;
    sim.powers.captureReplay = this.replayCapture;
    this.initialLoadout = [...sim.powers.loadout];
  }

  invalidateReplay(): void {
    if (this.replayCapture) this.sprintReplayUnavailable = true;
  }

  recordWorldAction(action: WorldAction): void {
    const sim = this.host.sim;
    if (this.replayCapture && sim.powers.captureReplay && !sim.won && this.sprintReplayInputs.length <= SPRINT_REPLAY_MAX_INPUTS) {
      this.sprintReplayInputs.push({ tick: this.host.ticksRun, kind: 'worldAction', action: { ...action } });
    }
  }

  get deathDelayMs(): number {
    return this.host.sim.modifiers.ironGary ? SPRINT.officialDeathMs : GARY.respawnMs;
  }

  onRespawnDue(): boolean {
    const sim = this.host.sim;
    if (!sim.modifiers.ironGary) return false;
    this.resetSprintReplay();
    sim.events.push({ type: 'sprintReset' });
    return true;
  }

  onMovementUpdated(now: number): void {
    const sim = this.host.sim;
    const g = sim.garyForSlot(1);
    if (g.isSurfing(now)) sim.boostZeal(SKILL.surfZealPerSec * (TICK_MS / 1000));
    if (!sim.won) sim.peakZeal = Math.max(sim.peakZeal, g.zeal);
  }

  onProgress(now: number): void {
    const sim = this.host.sim;
    if (!sim.garyForSlot(1).alive || sim.won) return;
    this.recordSprintSplits(now);
    this.recordGhostSample(now);
  }

  onSprintWin(now: number): void {
    this.sprintWinTick = this.host.ticksRun;
    this.finishSprint(now);
  }

  /**
   * Export this finished Official Sunset Sprint run as a compact deterministic replay payload.
   * Returns null unless the run is an untainted Official Sprint win with <= 4000 inputs.
   */
  exportSprintReplay(courseRev: number): SprintReplayPayload | null {
    const sim = this.host.sim;
    if (!this.replayCapture || !sim.officialSprint || sim.tainted) return null;
    if (sim.debug.invincible || sim.debug.infiniteFaith || sim.debug.ignoreLures) return null;
    if (this.sprintReplayUnavailable) return null;
    if (this.sprintReplayInputs.length > SPRINT_REPLAY_MAX_INPUTS) return null;
    if (!sim.won || sim.wonAt === null || sim.deaths > 0) return null;
    return {
      version: 1,
      levelId: sim.level.id,
      courseRevision: courseRev,
      seed: sim.seed,
      loadout: [...this.initialLoadout],
      totalTicks: this.sprintWinTick ?? this.host.ticksRun,
      timeMs: Math.round(sim.wonAt),
      inputs: this.sprintReplayInputs.map((input) => ({ ...input })),
    };
  }

  recordInput(input: SprintReplayAction): void {
    if (!this.replayCapture || this.host.sim.won) return;
    if (this.sprintReplayInputs.length > SPRINT_REPLAY_MAX_INPUTS) return;
    this.sprintReplayInputs.push({ ...input, tick: this.host.ticksRun } as SprintReplayInput);
  }

  private resetSprintReplay(): void {
    this.sprintReplayInputs.length = 0;
    this.sprintWinTick = null;
  }

  private recordSprintSplits(now: number) {
    const g = this.host.sim.gary;
    while (this.nextSplitIndex < this.sprintSplits.length) {
      const split = this.sprintSplits[this.nextSplitIndex];
      if (g.x < split.x) break;
      const index = this.nextSplitIndex++;
      const elapsedMs = Math.round(now);
      const prevMs = this.sprintSplitTimes[index - 1] ?? 0;
      const segmentMs = elapsedMs - prevMs;
      this.sprintSplitTimes.push(elapsedMs);
      this.sprintSegmentTimes.push(segmentMs);
      this.host.sim.events.push({ type: 'sprintSplit', index, label: split.label, elapsedMs, segmentMs });
    }
  }

  recordGhostSample(now: number, force = false) {
    if (!force && now - this.lastGhostSampleAt + 1e-6 < SPRINT.ghostSampleMs) return;
    const g = this.host.sim.gary;
    const sample: GhostSample = [Math.round(now), Math.round(g.x), Math.round(g.y)];
    const prev = this.ghostSamples[this.ghostSamples.length - 1];
    if (prev && prev[0] === sample[0]) {
      this.ghostSamples[this.ghostSamples.length - 1] = sample;
      return;
    }
    const max = Math.max(2, Math.floor(SPRINT.ghostMaxSamples));
    if (this.ghostSamples.length >= max) {
      // Preserve the initial t=0 breadcrumb and let the final winning sample replace the tail.
      if (force) this.ghostSamples[this.ghostSamples.length - 1] = sample;
      return;
    }
    this.ghostSamples.push(sample);
    if (!force) this.lastGhostSampleAt = now;
  }

  private finishSprint(now: number) {
    const elapsedMs = Math.round(now);
    const lastSplitMs = this.sprintSplitTimes[this.sprintSplitTimes.length - 1] ?? 0;
    this.sprintSegmentTimes.push(elapsedMs - lastSplitMs);
    this.recordGhostSample(now, true);
  }

}
