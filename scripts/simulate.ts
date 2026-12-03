// Headless run of the simulation, no browser. Gary walks with no god helping.
// Usage: npx tsx scripts/simulate.ts [seconds] [startX]
import { Sim } from '../src/sim/sim';

const seconds = Number(process.argv[2] ?? 30);
const startX = process.argv[3] ? Number(process.argv[3]) : undefined;
const sim = new Sim({ startX });
let lastState = '';
for (let i = 0; i < seconds * 60; i++) {
  sim.tick();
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
