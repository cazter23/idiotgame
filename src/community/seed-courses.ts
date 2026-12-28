// Curated showcase courses for LocalCommunityService so the Community Board
// feels alive out of the box before connecting to Cloudflare Pages + D1.

import { encodeCustomLevel } from '../sim/custom-codec';
import { cloneCustomLevel, CUSTOM_LEVEL_V2, type CustomLevelDoc } from '../sim/custom-level';
import { CUSTOM_TEMPLATES } from '../sim/custom-templates';
import {
  COMMUNITY_CODEC_VERSION,
  COMMUNITY_PHYSICS_VERSION,
  type CommunityCourseDetail,
  type CourseLeaderboardEntry,
} from './types';

export interface StoredLocalCourse extends CommunityCourseDetail {
  seeded?: boolean;
  leaderboard: CourseLeaderboardEntry[];
}

function templateDoc(id: string): CustomLevelDoc {
  const found = CUSTOM_TEMPLATES.find((t) => t.id === id) ?? CUSTOM_TEMPLATES[0];
  return cloneCustomLevel(found.build());
}

function buildShowcaseDocs(): Array<{
  shortCode: string;
  doc: CustomLevelDoc;
  description: string;
  featured: boolean;
  allowRemix: boolean;
  plays: number;
  clears: number;
  likes: number;
  creatorClearMs: number;
  daysAgo: number;
  leaderboard: CourseLeaderboardEntry[];
}> {
  const warmUp = templateDoc('blank-foothills');
  warmUp.id = 'seed-sunny-sprint';
  warmUp.name = 'Sunny Warm-Up Slope';
  warmUp.author = 'Heaven HR';
  warmUp.verified = true;
  warmUp.clearTimeMs = 19_400;
  warmUp.items = [
    { id: 'sign-1', kind: 'sign', x: 280, text: 'FIRST DAY', subtitle: 'GUST THE BEAR' },
    { id: 'pond-1', kind: 'pond', x: 760, width: 220, depth: 95 },
    { id: 'bear-1', kind: 'bear', x: 1520, patrolHalfWidth: 100, facing: -1 },
    { id: 'split-1', kind: 'split', x: 1960, label: 'Halfway Meadow' },
    { id: 'goat-1', kind: 'goat', x: 2480, patrolHalfWidth: 50, facing: -1 },
  ];

  const bears = templateDoc('bears-and-boulders');
  bears.id = 'seed-bears-boulders';
  bears.name = 'Bear & Boulder Run';
  bears.author = 'Intern_04';
  bears.verified = true;
  bears.clearTimeMs = 38_200;

  const skyway = templateDoc('nimbus-sky-run');
  skyway.id = 'seed-nimbus-skyway';
  skyway.name = 'Nimbus Skyway';
  skyway.author = 'CloudOps';
  skyway.verified = true;
  skyway.clearTimeMs = 46_800;

  const caldera = templateDoc('volcano-gauntlet');
  caldera.id = 'seed-caldera-express';
  caldera.name = 'Caldera Express';
  caldera.author = 'MagmaDave';
  caldera.verified = true;
  caldera.clearTimeMs = 54_600;

  const mirage = templateDoc('blank-foothills');
  mirage.version = CUSTOM_LEVEL_V2;
  mirage.id = 'seed-mirage-gauntlet';
  mirage.name = 'Mirage Pendulum Run';
  mirage.author = 'SunClerk';
  mirage.theme = 'desert-mirage';
  mirage.loadout = ['gust', 'earth', 'chrono'];
  mirage.lockedLoadout = true;
  mirage.summitX = 4600;
  mirage.seed = 50505;
  mirage.surface = [
    { x: 0, y: 3000 },
    { x: 520, y: 2960 },
    { x: 1120, y: 2880 },
    { x: 1840, y: 2800 },
    { x: 2560, y: 2700 },
    { x: 3320, y: 2590 },
    { x: 3980, y: 2490 },
    { x: 4600, y: 2380 },
  ];
  mirage.items = [
    { id: 'sign-m1', kind: 'sign', x: 320, text: 'SUN TEMPLE', subtitle: 'TIME THE SWING' },
    { id: 'sand-1', kind: 'quicksand', x: 780, width: 240, depth: 120 },
    { id: 'devil-1', kind: 'dustDevil', x: 1320, patrolHalfWidth: 110, speed: 1.5, radius: 36 },
    { id: 'pend-1', kind: 'sunPendulum', x: 1960, yOffset: -220, armLength: 170, bobRadius: 30, periodMs: 3200 },
    { id: 'split-m1', kind: 'split', x: 2380, label: 'Hall of Sand' },
    { id: 'prism-1', kind: 'solarPrism', x: 2960, yOffset: -210, range: 260, periodMs: 3600 },
    { id: 'pend-2', kind: 'sunPendulum', x: 3640, yOffset: -220, armLength: 175, bobRadius: 30, periodMs: 2800 },
    { id: 'sand-2', kind: 'quicksand', x: 4120, width: 220, depth: 120 },
  ];
  mirage.verified = true;
  mirage.clearTimeMs = 42_100;

  const hrShift = templateDoc('blank-foothills');
  hrShift.version = CUSTOM_LEVEL_V2;
  hrShift.id = 'seed-overtime-audit';
  hrShift.name = 'Overtime Stamp Audit';
  hrShift.author = 'VP_Of_Gary';
  hrShift.theme = 'celestial';
  hrShift.loadout = ['gust', 'nimbus', 'chrono'];
  hrShift.lockedLoadout = true;
  hrShift.summitX = 4800;
  hrShift.seed = 60606;
  hrShift.surface = [
    { x: 0, y: 3000 },
    { x: 560, y: 2960 },
    { x: 1200, y: 2890 },
    { x: 1920, y: 2820 },
    { x: 2680, y: 2730 },
    { x: 3420, y: 2640 },
    { x: 4120, y: 2550 },
    { x: 4800, y: 2450 },
  ];
  hrShift.items = [
    { id: 'sign-h1', kind: 'sign', x: 320, text: 'LATE SHIFT', subtitle: 'WATCH THE STAMPS' },
    { id: 'stamp-1', kind: 'rubberStamp', x: 860, hoverHeight: 220, periodMs: 3200 },
    { id: 'monitor-1', kind: 'hallMonitor', x: 1520, patrolHalfWidth: 120 },
    { id: 'chasm-h1', kind: 'chasm', x: 2140, width: 240, depth: 260 },
    { id: 'split-h1', kind: 'split', x: 2520, label: 'Approvals Desk' },
    { id: 'stamp-2', kind: 'rubberStamp', x: 3020, hoverHeight: 220, periodMs: 2800 },
    { id: 'dome-1', kind: 'starlightDome', x: 3560, yOffset: -90, radius: 130, gravityScale: 0.35 },
    { id: 'flare-1', kind: 'sunFlare', x: 4160, height: 250, halfWidth: 46, periodMs: 3400 },
  ];
  hrShift.verified = true;
  hrShift.clearTimeMs = 61_500;

  return [
    {
      shortCode: '1001',
      doc: warmUp,
      description: 'A quick, breezy onboarding shift: one cold pond, one huggy bear, and one stubborn goat.',
      featured: true,
      allowRemix: true,
      plays: 142,
      clears: 98,
      likes: 64,
      creatorClearMs: 19_400,
      daysAgo: 12,
      leaderboard: [
        { rank: 1, handle: 'GustGuru', timeMs: 16_200, deaths: 0, achievedAt: Date.now() - 86400_000 * 3 },
        { rank: 2, handle: 'Heaven HR', timeMs: 19_400, deaths: 0, achievedAt: Date.now() - 86400_000 * 12 },
        { rank: 3, handle: 'MarmotFan', timeMs: 22_800, deaths: 1, achievedAt: Date.now() - 86400_000 * 6 },
      ],
    },
    {
      shortCode: '1002',
      doc: bears,
      description: 'A rowdy autumn ridge with an impatient bear, a sketchy chasm, and downhill rocks that refuse to yield.',
      featured: true,
      allowRemix: true,
      plays: 118,
      clears: 46,
      likes: 51,
      creatorClearMs: 38_200,
      daysAgo: 9,
      leaderboard: [
        { rank: 1, handle: 'PillarPro', timeMs: 34_100, deaths: 0, achievedAt: Date.now() - 86400_000 * 2 },
        { rank: 2, handle: 'Intern_04', timeMs: 38_200, deaths: 0, achievedAt: Date.now() - 86400_000 * 9 },
      ],
    },
    {
      shortCode: '1003',
      doc: skyway,
      description: 'Breezy glacier gaps, steam geysers, and sky lifts made for chaining Nimbus bounces into Halo Tether swings.',
      featured: true,
      allowRemix: true,
      plays: 94,
      clears: 31,
      likes: 73,
      creatorClearMs: 46_800,
      daysAgo: 6,
      leaderboard: [
        { rank: 1, handle: 'CloudOps', timeMs: 46_800, deaths: 0, achievedAt: Date.now() - 86400_000 * 6 },
        { rank: 2, handle: 'SkyBouncer', timeMs: 49_300, deaths: 1, achievedAt: Date.now() - 86400_000 * 4 },
      ],
    },
    {
      shortCode: '1004',
      doc: caldera,
      description: 'Lava pits, mortar vents, bouncy shrooms, and a seesaw slab over magma. Good luck, Gary.',
      featured: false,
      allowRemix: true,
      plays: 120,
      clears: 18,
      likes: 59,
      creatorClearMs: 54_600,
      daysAgo: 4,
      leaderboard: [
        { rank: 1, handle: 'MagmaDave', timeMs: 54_600, deaths: 1, achievedAt: Date.now() - 86400_000 * 4 },
      ],
    },
    {
      shortCode: '1005',
      doc: mirage,
      description: 'Locked Chrono kit! Freeze pendulums and solar beams across sinking temple sands.',
      featured: true,
      allowRemix: false,
      plays: 76,
      clears: 24,
      likes: 44,
      creatorClearMs: 42_100,
      daysAgo: 2,
      leaderboard: [
        { rank: 1, handle: 'SunClerk', timeMs: 42_100, deaths: 0, achievedAt: Date.now() - 86400_000 * 2 },
      ],
    },
    {
      shortCode: '1006',
      doc: hrShift,
      description: 'Kaizo-lite Heaven HR gauntlet: rubber stamps, hall monitors, starlight gravity, and flares.',
      featured: false,
      allowRemix: true,
      plays: 88,
      clears: 4,
      likes: 82,
      creatorClearMs: 61_500,
      daysAgo: 1,
      leaderboard: [
        { rank: 1, handle: 'VP_Of_Gary', timeMs: 61_500, deaths: 2, achievedAt: Date.now() - 86400_000 },
      ],
    },
  ];
}

export function createSeededLocalCourses(now = Date.now()): StoredLocalCourse[] {
  return buildShowcaseDocs().map((entry) => {
    const code = encodeCustomLevel(entry.doc);
    const createdAt = now - entry.daysAgo * 86_400_000;
    return {
      id: entry.doc.id,
      shortCode: entry.shortCode,
      title: entry.doc.name,
      author: entry.doc.author ?? 'Heaven HR',
      authorId: `seed-${entry.shortCode}`,
      description: entry.description,
      theme: entry.doc.theme,
      loadout: [...entry.doc.loadout],
      lockedLoadout: Boolean(entry.doc.lockedLoadout),
      lengthPx: Math.round(entry.doc.summitX),
      itemCount: entry.doc.items.length,
      allowRemix: entry.allowRemix,
      featured: entry.featured,
      plays: entry.plays,
      clears: entry.clears,
      likes: entry.likes,
      creatorClearMs: entry.creatorClearMs,
      physicsVersion: COMMUNITY_PHYSICS_VERSION,
      codecVersion: COMMUNITY_CODEC_VERSION,
      createdAt,
      updatedAt: createdAt,
      code,
      seeded: true,
      leaderboard: entry.leaderboard.map((row) => ({ ...row })),
    };
  });
}
