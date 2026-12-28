import type { CustomItemKind } from '../sim/custom-level';

export type PaletteDanger = 'lethal' | 'tricky' | 'helpful' | 'neutral';

export interface PaletteObjectInfo {
  /** Short role tag shown above the object name. */
  role: string;
  /** Severity/usage tint for the info panel. */
  danger: PaletteDanger;
  /** One sentence explaining how Gary reacts to this object. */
  garyReacts: string;
  /** Optional practical builder tip. */
  tip: string;
}

/** Exhaustive object explainer copy used by the palette info panel and tooltips. */
export const PALETTE_OBJECT_INFO: Record<CustomItemKind, PaletteObjectInfo> = {
  pond: {
    role: 'Pit hazard',
    danger: 'lethal',
    garyReacts: 'Spots a shiny fish and dives straight in — he never learned to swim.',
    tip: 'Bridge it with a platform, or lure him away with a sign.',
  },
  chasm: {
    role: 'Pit hazard',
    danger: 'lethal',
    garyReacts: 'Sees a shiny coin at the bottom and leaps right through the rickety bridge.',
    tip: 'Drop boulders or raise earth to catch him mid-fall.',
  },
  lavaPit: {
    role: 'Pit hazard',
    danger: 'lethal',
    garyReacts: 'Thinks the glowing soup looks warm and delicious.',
    tip: 'A Sky Boulder cools it into a temporary stepping stone.',
  },
  quicksand: {
    role: 'Pit hazard',
    danger: 'lethal',
    garyReacts: 'Grabs the buried relic and refuses to let go while sinking.',
    tip: 'Gust him across or bridge it with a solid platform.',
  },
  bear: {
    role: 'Wildlife hazard',
    danger: 'lethal',
    garyReacts: 'Immediately attempts a big fluffy hug. The bear does not agree.',
    tip: 'Gust the bear back, or drop a boulder between them.',
  },
  goat: {
    role: 'Wildlife hazard',
    danger: 'tricky',
    garyReacts: 'Gets headbutted downhill every time the goat charges.',
    tip: 'Gust the goat uphill to turn it into a friendly boost.',
  },
  beehive: {
    role: 'Wildlife hazard',
    danger: 'tricky',
    garyReacts: 'Pokes the hive for honey, then sprints uphill chased by angry bees.',
    tip: 'Often survivable if the landing zone ahead is clear.',
  },
  chomper: {
    role: 'Wildlife hazard',
    danger: 'lethal',
    garyReacts: 'Reaches for the glowing berry dangling inside the jaws.',
    tip: 'Jab it shut with a Sky Boulder or snap it with Gust.',
  },
  boulderZone: {
    role: 'Rolling hazard',
    danger: 'lethal',
    garyReacts: 'Walks into the trigger zone and gets bowled over by rolling boulders.',
    tip: 'Blow boulders back uphill, or use one as a step.',
  },
  snowballZone: {
    role: 'Rolling hazard',
    danger: 'lethal',
    garyReacts: 'Gets flattened by growing snowballs rolling down the slope.',
    tip: 'Gust snowballs while they are still small.',
  },
  fallingTree: {
    role: 'Falling hazard',
    danger: 'lethal',
    garyReacts: 'Walks under the creaking trunk just as it tips over.',
    tip: 'Prop it with an Earth pillar to make a timber ramp.',
  },
  avalanche: {
    role: 'Falling hazard',
    danger: 'lethal',
    garyReacts: 'Crosses the trigger line and is buried under a wall of snow slabs.',
    tip: 'Build shelter with Earth or keep Gary out of the runout lane.',
  },
  snowballPatch: {
    role: 'Falling hazard',
    danger: 'tricky',
    garyReacts: 'Gets packed into a runaway snowball and rolled down the runout slope.',
    tip: 'Usually survivable if the landing is soft — or stop him early.',
  },
  crumbleBridge: {
    role: 'Structure',
    danger: 'tricky',
    garyReacts: 'Steps onto the bridge and keeps going as it shakes apart beneath him.',
    tip: 'Give him a shorter route, or let him fall for a gag.',
  },
  platform: {
    role: 'Structure',
    danger: 'helpful',
    garyReacts: 'Treats the ledge as a normal place to walk and turn around.',
    tip: 'Use jump-through ledges for high routes; solid blocks for walls.',
  },
  movingPlatform: {
    role: 'Structure',
    danger: 'helpful',
    garyReacts: 'Hops aboard and rides it between the two markers.',
    tip: 'Link it to a Trigger Pedal for timing puzzles.',
  },
  rotatingSlab: {
    role: 'Structure',
    danger: 'tricky',
    garyReacts: 'Gets flipped, seesawed or launched depending on how he lands.',
    tip: 'Seesaw mode makes a ramp; continuous spin makes a launcher.',
  },
  mushroom: {
    role: 'Structure',
    danger: 'helpful',
    garyReacts: 'Boings off the springy cap and sails high into the air.',
    tip: 'Place it under high platforms to create alternate routes.',
  },
  cornice: {
    role: 'Structure',
    danger: 'lethal',
    garyReacts: 'Steps onto the snowy overhang right before it cracks away.',
    tip: 'Great for a suspense beat before a survivable drop.',
  },
  soulTube: {
    role: 'Structure',
    danger: 'tricky',
    garyReacts: 'Gets vacuumed into Heaven HR sorting and spat out one of two exits.',
    tip: 'Use the Reject exit to send him back, Express to send him ahead.',
  },
  geyser: {
    role: 'Element',
    danger: 'tricky',
    garyReacts: 'Rides the outer steam plume upward — the hot core hurts.',
    tip: 'Tilt the plume to guide a safe launch arc.',
  },
  blowhole: {
    role: 'Element',
    danger: 'lethal',
    garyReacts: 'Gets blasted by the magma core or lifted by the outer updraft.',
    tip: 'Time it with Phase Offset to sync with other hazards.',
  },
  lavaVent: {
    role: 'Element',
    danger: 'lethal',
    garyReacts: 'Gets pelted by arcing magma bombs once he trips the zone.',
    tip: 'Deflect bombs with Gust or smash them mid-air with Boulder.',
  },
  updraft: {
    role: 'Element',
    danger: 'helpful',
    garyReacts: 'Floats gently upward while inside the warm air column.',
    tip: 'Stack with a platform to create a safe climbing route.',
  },
  storm: {
    role: 'Element',
    danger: 'lethal',
    garyReacts: 'Stands underneath reaching for the sparkles and gets struck.',
    tip: 'Plant an Earth rod nearby or Gust the cloud away.',
  },
  iceZone: {
    role: 'Element',
    danger: 'tricky',
    garyReacts: 'Slides dramatically across the slick sheen with barely any control.',
    tip: 'Useful before a jump or a pit for extra chaos.',
  },
  windZone: {
    role: 'Element',
    danger: 'tricky',
    garyReacts: 'Gets shoved along the slope by periodic gusts.',
    tip: 'Earth pillars act as windbreaks; pair with boulders for fun.',
  },
  powderZone: {
    role: 'Element',
    danger: 'helpful',
    garyReacts: 'Wades slowly through the deep snow and lands softly.',
    tip: 'Use it to cushion long drops and slow runaway Gary down.',
  },
  screeZone: {
    role: 'Element',
    danger: 'tricky',
    garyReacts: 'Loses traction on the loose gravel as pebbles skitter downhill.',
    tip: 'Combines well with a steep slope or a waiting hazard.',
  },
  dustDevil: {
    role: 'Element',
    danger: 'tricky',
    garyReacts: 'Gets swept skyward by the wandering whirlwind.',
    tip: 'Its lift can rescue Gary — or toss him somewhere worse.',
  },
  sunPendulum: {
    role: 'Element',
    danger: 'lethal',
    garyReacts: 'Walks into the swinging brass sun-disc at exactly the wrong beat.',
    tip: 'Chrono can freeze the swing for a safe gap.',
  },
  solarPrism: {
    role: 'Element',
    danger: 'lethal',
    garyReacts: 'Gets seared by the sweeping crystal sunbeam.',
    tip: 'Tune the sweep angles to carve a safe corridor.',
  },
  starlightDome: {
    role: 'Element',
    danger: 'helpful',
    garyReacts: 'Floats gently across the low-gravity bubble.',
    tip: 'Drift values can carry him sideways over gaps.',
  },
  sunFlare: {
    role: 'Element',
    danger: 'lethal',
    garyReacts: 'Lingers in the telegraphed solar column and gets toasted.',
    tip: 'The warning glow gives you a beat to push Gary clear.',
  },
  rubberStamp: {
    role: 'Element',
    danger: 'lethal',
    garyReacts: 'Stops under the giant floating stamp to read the paperwork.',
    tip: 'Time its slam with Phase Offset; the label is customizable.',
  },
  hallMonitor: {
    role: 'Element',
    danger: 'lethal',
    garyReacts: 'Gets caught rule-breaking by the patrolling clipboard drone.',
    tip: 'Its hover height affects which routes are patrolled.',
  },
  sign: {
    role: 'Marker',
    danger: 'neutral',
    garyReacts: 'Reads your warning, then usually ignores it.',
    tip: 'Pure decoration and storytelling — no collision.',
  },
  split: {
    role: 'Marker',
    danger: 'neutral',
    garyReacts: 'Doesn’t notice the gate, but Sunset Sprint timers do!',
    tip: 'Place these along a sprint route to record split times.',
  },
  checkpoint: {
    role: 'Marker',
    danger: 'helpful',
    garyReacts: 'Respawns here after his next disaster instead of Base Camp.',
    tip: 'Give Gary (and the player) a fair second chance.',
  },
  triggerPad: {
    role: 'Marker',
    danger: 'helpful',
    garyReacts: 'Steps on the pedal and activates whatever it is linked to.',
    tip: 'Wire multiple targets, add a delay, or use Pick on Canvas in the Inspector.',
  },
  quipTrigger: {
    role: 'Marker',
    danger: 'neutral',
    garyReacts: 'Walks past the invisible marker and blurts out your custom line.',
    tip: 'Invisible during play — use it for custom comedy beats on platforms or the trail.',
  },
  gravityZone: {
    role: 'Element',
    danger: 'tricky',
    garyReacts: 'Feels the room go floaty or extra heavy while inside the pocket.',
    tip: 'Use cool low gravity for moon-hops or warm heavy gravity for slam shafts.',
  },
  prop: {
    role: 'Scenery',
    danger: 'neutral',
    garyReacts: 'Ignores it completely — it sits behind the trail as set dressing.',
    tip: 'Choose from 16 story props in the Inspector.',
  },
};
