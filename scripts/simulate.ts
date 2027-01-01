// Headless run of the simulation, no browser. Gary walks with no god helping.
// Usage: npm run sim -- [seconds] [startX] [seed] [--level=<id>]
import { DEFAULT_LEVEL_ID } from '../src/sim/level';
import { Sim } from '../src/sim/sim';

const args = process.argv.slice(2);
const levelArg = args.find((a) => a.startsWith('--level='));
const levelId = levelArg ? levelArg.slice('--level='.length) : DEFAULT_LEVEL_ID;
const nums = args.filter((a) => !a.startsWith('--'));
const seconds = Number(nums[0] ?? 30);
const startX = nums[1] ? Number(nums[1]) : undefined;
const seed = nums[2] ? Number(nums[2]) : undefined;
function failUsage(message: string): never {
  console.error(message);
  console.error('Usage: npm run sim -- [seconds] [startX] [seed] [--level=<id>]');
  process.exit(1);
}
if (!Number.isFinite(seconds) || seconds <= 0) {
  failUsage(`Invalid seconds: ${nums[0] ?? '(missing)'}`);
}
if (startX !== undefined && !Number.isFinite(startX)) {
  failUsage(`Invalid startX: ${nums[1]}`);
}
if (seed !== undefined && !Number.isFinite(seed)) {
  failUsage(`Invalid seed: ${nums[2]}`);
}
const sim = new Sim({ levelId, startX, seed });
let lastState = '';
// Ragdoll sanity: how far the body went, how hard it bounced, whether the joints held.
let rag: { from: { x: number; y: number }; gap: number; broken: boolean } | null = null;
for (let i = 0; i < seconds * 60; i++) {
  sim.tick();
  const rd = sim.ragdoll;
  if (rd) {
    rag ??= { from: rd.pelvis, gap: 0, broken: false };
    rag.gap = Math.max(rag.gap, rd.jointGap());
    if (rd.bodies.some((b) => !Number.isFinite(b.position.x + b.position.y))) rag.broken = true;
    (rag as { last?: unknown }).last = { p: rd.pelvis, thuds: rd.thuds };
  } else if (rag) {
    const last = (rag as { last?: { p: { x: number; y: number }; thuds: number } }).last!;
    const moved = Math.hypot(last.p.x - rag.from.x, last.p.y - rag.from.y);
    const bad = rag.broken || rag.gap > 6;
    console.log(
      `        ragdoll: tumbled ${moved.toFixed(0)}px, ${last.thuds} thuds, joint gap ${rag.gap.toFixed(1)}px${bad ? '  <-- RAGDOLL BROKE' : ''}`,
    );
    rag = null;
  }
  const g = sim.gary;
  const st = `${g.state}${g.target ? ':' + g.target.kind : ''}`;
  if (st !== lastState) {
    console.log(`${(sim.now / 1000).toFixed(1).padStart(5)}s  x=${g.x.toFixed(0).padStart(5)}  alt=${sim.altitude.toFixed(0).padStart(3)}m  ${st}`);
    lastState = st;
  }
  for (const e of sim.drainEvents()) {
    if (e.type === 'death') console.log(`        DEATH (${e.kind}): ${e.cause}`);
    if (e.type === 'shrine') console.log(`        SHRINE to ${e.to}`);
    if (e.type === 'win') console.log('        WIN');
  }
}
console.log(`\ndeaths=${sim.deaths} best=${sim.bestAlt.toFixed(0)}m shrines=${sim.shrines.length}`);
