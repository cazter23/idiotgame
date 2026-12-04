// The mountain. One continuous surface, walked left to right (uphill = smaller y).

export interface Pt {
  x: number;
  y: number;
}

export interface PondDef {
  x1: number;
  x2: number;
  surfaceY: number;
  bottomY: number;
}

export interface BearDef {
  minX: number;
  maxX: number;
  y: number;
}

export interface ChasmDef {
  x1: number;
  x2: number;
  topY: number;
  floorY: number;
}

export interface BoulderZoneDef {
  /** Gary inside [fromX, toX] triggers boulders. */
  fromX: number;
  toX: number;
  spawn: Pt;
  minGapMs: number;
  maxGapMs: number;
}

export interface StormDef {
  /** Where the storm cloud hangs (it's STORM.cloudHeight above the ground here). */
  x: number;
}

export interface LevelDef {
  surface: Pt[];
  start: Pt;
  summitX: number;
  sun: Pt;
  ponds: PondDef[];
  bears: BearDef[];
  chasms: ChasmDef[];
  boulderZones: BoulderZoneDef[];
  storms: StormDef[];
}

export function buildLevel(): LevelDef {
  const surface: Pt[] = [];
  let x = -400;
  let y = 3000;
  const at = (nx: number, ny: number) => {
    x = nx;
    y = ny;
    surface.push({ x, y });
  };

  // Left boundary wall, then the base camp.
  surface.push({ x: -400, y: 2300 });
  at(-400, 3000);
  at(300, 3000);

  // Meadow.
  at(700, 2880);
  at(900, 2840);

  // Pond #1: a dip full of water.
  const ponds: PondDef[] = [];
  at(940, 2935);
  at(1120, 2945);
  at(1160, 2858);
  ponds.push({ x1: 900, x2: 1160, surfaceY: 2852, bottomY: 2945 });
  at(1300, 2818);

  // Up to the bear plateau.
  at(1700, 2680);
  at(2300, 2668);
  const bears: BearDef[] = [{ minX: 1850, maxX: 2200, y: 2640 }];

  // Up to the chasm.
  at(2650, 2540);
  const chasms: ChasmDef[] = [{ x1: 2650, x2: 2900, topY: 2540, floorY: 2860 }];
  at(2650, 2860);
  at(2900, 2860);
  at(2900, 2540);
  at(3100, 2500);

  // Boulder slope #1.
  at(3900, 2180);
  const boulderZones: BoulderZoneDef[] = [
    { fromX: 3000, toX: 3960, spawn: { x: 3870, y: 2110 }, minGapMs: 4200, maxGapMs: 7000 },
  ];
  at(4100, 2150);

  // Pond #2, then bear #2. The bear patrols the top end of the plateau, so a shrine earned on the
  // pond's far bank doesn't respawn Gary right in front of it.
  at(4140, 2245);
  at(4300, 2255);
  at(4340, 2158);
  ponds.push({ x1: 4100, x2: 4340, surfaceY: 2152, bottomY: 2255 });
  at(4500, 2120);
  at(4950, 2100);
  bears.push({ minX: 4720, maxX: 4900, y: 2070 });

  // Final climb, with boulders coming down at you.
  at(5400, 1880);
  at(6200, 1580);
  boulderZones.push({ fromX: 5300, toX: 6250, spawn: { x: 6170, y: 1510 }, minGapMs: 3200, maxGapMs: 5500 });
  // Over the ridge: a little storm cloud between Gary and the summit.
  const storms: StormDef[] = [{ x: 6400 }];
  at(6900, 1560);
  at(8400, 1540);
  at(8400, 900);

  return {
    surface,
    start: { x: 0, y: 2970 },
    summitX: 6550,
    sun: { x: 6720, y: 1180 },
    ponds,
    bears,
    chasms,
    boulderZones,
    storms,
  };
}
