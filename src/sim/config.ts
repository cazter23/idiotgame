// Every gameplay number lives here, so the game can be tuned without hunting through code.
//
// Rules for this file (a test checks them):
// - Each tunable number has a /** plain-English comment */ on the line above it. The in-game
//   tuning panel (?tune) shows that comment, so write it for a player, not a programmer.
// - Optional slider range at the end of the comment: [min, max]. Otherwise the panel guesses.
// - Code reads these values when it needs them (not once at startup), so changing them live
//   in the tuning panel works. Sizes are the exception: they apply on restart (R).
//
// Units: the simulation is 2D "world px" (y points down, Matter.js), 60 ticks per second.
// Speeds are px per tick; times are milliseconds. 10 px = 1 metre on the altimeter.
// Nothing in src/sim/ may import three.js or touch the DOM.

export const TICK_MS = 1000 / 60;

/** 10 px of world = 1 metre on the altimeter. */
export const PX_PER_METRE = 10;

export const WIPEOUT = {
  /** How long a backward Gust holds the sled below the collision limit, in ms. */
  brakeMs: 2050,
  /** Minimum takeoff speed for the marked practice and snowboard ramps. */
  rampSpeed: 11,
  /** Minimum forward speed from a deliberate chair dismount. */
  chairPush: 12.5,
  /** Upward boost when leaving the chair before the cable snaps. */
  chairLift: 15,
  /** Minimum forward speed off the summit ramp. */
  summitSpeed: 8,
  /** Faith earned by sticking a snowboard trick. */
  trickFaith: 10,
  /** Extra angle forgiveness on casual snowboard landings, in radians. */
  casualTolerance: 0.35,
  /** Top horizontal speed on a sled or board. */
  rideLimit: 14,
  /** Rolling resistance as a fraction of speed per tick. */
  rideDrag: 0.003,
  /** Minimum speed Gary can push a stuck sled up to. */
  pushOff: 4,
  /** Speed above which a fence breaks the sled. */
  wreckSpeed: 9.5,
  /** Vertical landing speed that buckles the runners. */
  wreckFall: 12.5,
  /** Upward speed from a downhill ramp. */
  rampLift: 7.5,
  /** Airborne spin per unit of sideways gust. */
  boardTorque: 0.007,
  /** Maximum landing angle error in radians. */
  boardTolerance: 0.72,
  /** Snowball growth per pixel rolled. */
  rollGrowth: 0.044,
  /** Distance before a danger where Gary notices it, including at sled speed. */
  warningDistance: 1150,
  /** Fastest safe collision speed against a striped pine or rock. */
  safeImpact: 6.8,
  /** Time to escape a critically cracked snowball in milliseconds. */
  crushMs: 1900,
  /** Portion of the crossing completed when the chair cable breaks. */
  snapAt: 0.8,
  /** How much a kicker spins an airborne snowboard per tick. */
  flipSpin: 0.044,
  /** Angle past which a head-first board landing is lethal, in radians. */
  headFirst: 1.45,
  /** Speed of lateral floe drift in the lake. */
  driftSpeed: 0.0018,
  /** Safe speed to skim the broken river crust. */
  skimSpeed: 7.5,
  /** Radius where the snowball starts cracking. */
  burstRadius: 79,
  /** Radius needed to plough through a cabin. */
  cabinRadius: 60,
  /** Chair cable travel per tick. */
  liftSpeed: 5,
  /** Length of the hanging chair arm. */
  liftArm: 130,
  /** Fraction of the lift trip when Gary stands up. */
  standAt: 0.52,
  /** Minimum downward speed for shattering a floe. */
  iceBreak: 10.5,
  /** Time Gary can spend submerged before drowning. */
  swimMs: 3200,
  /** Time to rescue Gary from the avalanche edge. */
  burialMs: 1300,
  /** Walking speed multiplier in untouched powder. */
  tunnelDrag: 0.65,
  /** Time before a buried Gary gets another shot at a sled. */
  remountMs: 750,
  /** Fraction of normal drag retained when coasting. */
  flatDrag: 0.55,
  /** Fraction of uphill resistance retained. */
  climbDrag: 0.75,
  /** Forward speed where extra travel gusts start losing thrust. */
  taperStart: 5,
  /** Forward speed where extra travel gusts reach minimum thrust. */
  taperEnd: 10,
  /** Fraction of forward thrust retained at high speed. [0, 1] */
  minThrust: 0.2,
  /** Horizontal speed after a timed snowball exit. */
  snowSpeed: 12.5,
  /** Upward speed after a timed snowball exit. */
  snowLift: 10,
  /** Horizontal launch speed from the edge of a plume. */
  steamSpeed: 11,
  /** Upward speed from the edge of a plume. */
  steamLift: 16,
  /** Distance before a vent where the first rumble begins. */
  approachPx: 580,
  /** Impact protection after a successful launch in ms. */
  launchGraceMs: 650,
  /** Position of the final jump lip. */
  jumpX: 10930,
  /** Minimum approach speed to spring off the ski jump. */
  jumpSpeed: 4,
  /** Forward kick gained by extending his legs on the lip. */
  jumpPush: 4,
  /** Upward speed from the summit kicker at minimum approach speed. */
  jumpLift: 19,
  /** Distance where a successful Earth cap gives way under Gary. */
  capReleasePx: 75,
  /** Air distance past the lip for a summit reaction. */
  jumpDistance: 180,
  /** Duration of launch chatter in ms. */
  reactionMs: 1100,
};

export const GARY = {
  /** Size of his walking body (restart to apply). The drawn human is taller than this. [10, 24] */
  radius: 16,
  /** How fast he strolls uphill when nothing has caught his eye. [0.5, 4] */
  walkSpeed: 1.6,
  /** How fast he charges at the thing he's obsessed with. [0.5, 6] */
  obsessSpeed: 2.6,
  /** How high he hops when he walks into something. [2, 12] */
  hopVelocity: 6.2,
  /** How long he stares at a hazard ("?" then "!") before charging it. Your reaction window. [0, 3000] */
  noticeMs: 900,
  /** How long he keeps trying to reach his obsession before he gets bored ("meh. boring."). [500, 12000] */
  boredomMs: 4000,
  /** After getting bored of something, how long he ignores it. [0, 30000] */
  ignoreMs: 8000,
  /** How hard a hit (sudden change in speed) has to be to kill him. Higher = tougher Gary. [5, 30] */
  lethalImpact: 12.5,
  /** How long he stays dizzy after a gust knocks him about. [0, 3000] */
  dazedMs: 700,
  /** A gust that changes his speed by more than this makes him dizzy. [0, 10] */
  gustDazeSpeed: 3.5,
  /** A gust stronger than this scrambles his brain: he forgets what he was obsessed with. [0, 14] */
  gustScrambleSpeed: 4.2,
  /** After a brain-scrambling gust, how long he ignores what he was chasing. [0, 10000] */
  scrambleIgnoreMs: 2500,
  /** How long Gary's boots yield to a gust before digging back in, in ms. [0, 800] */
  gustYieldMs: 180,
  /** How far behind him a non-threatening hazard can get before he stops U-turning for it. [60, 400] */
  obsessBehindDropPx: 150,
  /** How long he kneels and prays after witnessing a miracle. [0, 5000] */
  prayMs: 1800,
  /** Walking into something for this long makes him hop. [50, 2000] */
  stuckHopMs: 350,
  /** Minimum time between hops. [100, 3000] */
  hopCooldownMs: 900,
  /** Deaths within this long of one of your powers touching him are blamed on you. [0, 6000] */
  blameMs: 2500,
  /** Time from death to respawn. Long enough to enjoy the ragdoll, short enough to stay frantic. [500, 6000] */
  respawnMs: 2600,
  /** After respawning, hits can't kill him for this long. [0, 3000] */
  respawnGraceMs: 500,
  /** After respawning he stands still and gets his bearings this long before he goes looking for trouble. [0, 3000] */
  respawnPauseMs: 1000,
  /** Shortest quiet spell before he chats about nothing in particular while walking. [1000, 60000] */
  chatterMinMs: 7000,
  /** Longest quiet spell before he chats. [1000, 60000] */
  chatterMaxMs: 14000,
  /** After thanking you for a gust or a pillar, he won't thank you again for this long. [0, 10000] */
  reactGapMs: 3000,
  /** How fast Gary accelerates up to his normal walking speed on ground. [0.05, 1] */
  groundAccel: 0.3,
  /** Fraction of excess forward speed lost each tick on flat normal ground. [0.005, 0.15] */
  excessDrag: 0.024,
  /** Extra uphill speed resistance per tick when carrying momentum up a steep slope. [0, 0.15] */
  uphillDrag: 0.045,
  /** Downhill gravity boost per tick when running or tucking down a slope. [0, 0.25] */
  downhillGain: 0.075,
  /** Maximum unassisted downhill speed on normal ground (ice can go faster). [3, 12] */
  downhillMaxSpeed: 7.4,
  /** Hard horizontal ground speed safety cap so Gary never tunnels through geometry. [6, 20] */
  maxGroundSpeed: 13.5,
  /** Downhill slope angle in degrees where Gary enters an aerodynamic ski tuck. [6, 35] */
  tuckSlopeDeg: 13,
  /** Vertical clearance (px) above a hazard for a clean airborne pass-by glance instead of targeting. [40, 220] */
  airGlanceClearY: 92,
};

export const ICE = {
  /** How slippery icy terrain is (0 = frictionless, 0.05 = gritty ice; slab friction applies on restart). [0, 0.05] */
  friction: 0.004,
  /** How much horizontal boot grip Gary gets on ice each tick (lower = longer comedic slides). [0.01, 0.4] */
  traction: 0.045,
  /** Surface friction for boulders gliding over ice (lower = faster glide and less slowdown). [0, 0.05] */
  boulderFriction: 0.002,
};

export const WIND = {
  /** Quiet pause between alpine crosswind gusts, in milliseconds. [1000, 10000] */
  calmMs: 4200,
  /** Warning breeze before a full alpine gust hits, in milliseconds. [400, 3000] */
  telegraphMs: 1200,
  /** How long each alpine gust blows, in milliseconds. [500, 6000] */
  blowMs: 2200,
  /** Steady horizontal push on Gary during an alpine gust (noticeable on ice, never soft-locks). [0, 0.002] */
  garyForce: 0.00055,
  /** Horizontal nudge applied to rolling boulders during alpine gusts. [0, 0.005] */
  boulderForce: 0.0012,
  /** How far downwind an Earth pillar shelters Gary from alpine crosswinds. [50, 300] */
  windbreakRange: 150,
  /** Fraction of dry-ground walking speed resisted or boosted by alpine crosswinds when unsheltered. [0, 0.6] */
  dryGroundDrag: 0.34,
};

export const POND = {
  /** How long fish hide after a sky rock splashes down, including time for prayer. [1000, 15000] */
  splashMs: 8500,
  /** How close he has to be to notice the pond. [50, 800] */
  lureRadius: 300,
  /** How long he survives underwater once he dives. Your window to get him out. [500, 10000] */
  drownMs: 3500,
  /** How hard he swims down when he dives. [0, 0.5] */
  diveSink: 0.12,
  /** How hard he bobs up when he's not diving. [0, 1.5] */
  floatLift: 0.45,
  /** Water slows sideways movement each tick (1 = no drag). [0.5, 1] */
  dragX: 0.94,
  /** Water slows up/down movement each tick (1 = no drag). [0.5, 1] */
  dragY: 0.88,
  /** His swimming speed compared to walking. [0, 1.5] */
  swimFactor: 0.8,
  /** After a gust, water drag pauses this long so the gust can actually pull him out. [0, 2000] */
  gustGraceMs: 450,
  /** Horizontal speed above which Gary skims across the pond surface instead of sinking. [2, 12] */
  skimSpeed: 5.2,
  /** Lighter horizontal drag per tick while skimming across the top of a pond. [0.9, 1] */
  skimDragX: 0.985,
};

export const BEAR = {
  /** How far a sky rock's landing scares bears away. [0, 400] */
  shockRadius: 190,
  /** How close he has to be to notice a bear. [50, 800] */
  lureRadius: 330,
  /** How close he has to get to be mauled from the front (measured from his edge to the bear's middle). [10, 100] */
  reach: 44,
  /** Same, from behind. The bear can't see him back there, so small: he can hug its back until it turns round. [0, 100] */
  backReach: 10,
  /** Within this distance of the bear he counts as "in danger" (for earning shrines). [50, 400] */
  dangerDistance: 130,
  /** How fast the bear wanders back and forth. [0, 3] */
  patrolSpeed: 0.8,
  /** How fast a spooked bear runs away. [0, 8] */
  fleeSpeed: 3,
  /** How long a bear stays spooked, at least. [500, 15000] */
  scaredMs: 5000,
  /** A spooked bear stays spooked while Gary is close enough to notice it, and until he's been gone this long. [0, 5000] */
  calmMs: 1500,
  /** How far past its patrol area a spooked bear runs before stopping. [0, 600] */
  fleeRange: 150,
  /** A spooked bear stops running where the ground gets steeper than this (degrees), rather than halfway up a hill. [0, 45] */
  fleeMaxSlope: 8,
  /** A boulder hitting the bear faster than this spooks it. [0, 10] */
  boulderScareSpeed: 3,
  /** A gust stronger than this (where it hits the bear) spooks it. [0, 14] */
  gustScareStrength: 5,
};

export const GOAT = {
  /** How close Gary has to be to spot the mountain goat and want to pet it. [50, 800] */
  lureRadius: 380,
  /** How close Gary has to get before the goat lowers its horns to charge. [50, 500] */
  aggroRadius: 240,
  /** How long the goat paws the ground and lowers its horns before charging. [300, 3000] */
  windupMs: 960,
  /** How fast the goat charges head-first. [2, 12] */
  chargeSpeed: 5.4,
  /** Maximum time a single goat charge lasts before braking. [400, 4000] */
  chargeMs: 1600,
  /** Sideways launch speed when the goat headbutts Gary back down the mountain. [3, 18] */
  knockbackX: 8.8,
  /** Upward pop speed when the goat headbutts Gary into the air. [2, 16] */
  knockbackY: 6.8,
  /** How close the goat's horns have to get to headbutt Gary. [15, 80] */
  reach: 36,
  /** How long a bonked or gusted goat stays dizzy with stars spinning. [1000, 15000] */
  dazedMs: 5500,
  /** A dazed goat stays dizzy while Gary is nearby, and until he's been gone this long. [0, 5000] */
  calmMs: 1500,
  /** Minimum pause between consecutive headbutts so it doesn't juggle him infinitely. [300, 4000] */
  cooldownMs: 1400,
  /** A gust stronger than this (where it hits the goat) pushes and dazes it. [0, 14] */
  gustDazeStrength: 5,
  /** How far a sky boulder's landing dazes goats. [0, 400] */
  shockRadius: 190,
  /** A boulder hitting the goat faster than this dazes it. [0, 10] */
  boulderDazeSpeed: 2.5,
  /** How fast the goat paces on its ledge while waiting for Gary. [0, 3] */
  patrolSpeed: 0.65,
  /** Distance within which the goat's horns count as a danger zone. [50, 400] */
  dangerDistance: 160,
  /** Uphill horizontal launch speed when a redirected goat boosts Gary forward onto a shortcut. [5, 16] */
  boostVx: 9.2,
  /** Upward launch speed when a redirected goat boosts Gary uphill onto a shortcut. [5, 16] */
  boostVy: 10.2,
  /** Moderate gust strength that redirects a winding-up goat's charge direction without dazing it. [1.0, 6] */
  gustRedirectStrength: 1.8,
  /** Strongest forward gust that still redirects an alert/charging goat uphill instead of dazing it. [4, 14] */
  gustRedirectMaxStrength: 10,
};

export const TREE = {
  /** Default trunk length of a weakened Falling Tree, in px. [140, 340] */
  height: 225,
  /** Thickness of the falling tree trunk, in px. [14, 34] */
  thickness: 22,
  /** Groaning hinge telegraph duration before the trunk tips, in ms (must stay >= 1200). [1200, 3000] */
  groanMs: 1350,
  /** Duration of the physical rotational sweep as the trunk falls, in ms. [400, 1400] */
  fallMs: 760,
  /** Distance from the stump at which Gary triggers an approach-triggered weakened tree. [120, 420] */
  triggerRadius: 165,
  /** Gust strength needed during the groaning telegraph to flip the tree's fall direction. [1.5, 8] */
  gustFlipStrength: 3.0,
  /** Horizontal launch speed when the rising seesaw end of a tipping tree catapults Gary uphill. [4, 14] */
  seesawVx: 7.8,
  /** Upward launch speed when the rising seesaw end of a tipping tree catapults Gary uphill. [5, 16] */
  seesawVy: 11.2,
  /** Faith refunded when an Earth pillar catches and props a falling tree into a safe ramp. [0, 30] */
  propFaithRefund: 12,
  /** How long Gary keeps Hyped sprint speed after launching off an Earth-propped timber ramp, in ms. [0, 5000] */
  propHypedMs: 2200,
};

export const BEEHIVE = {
  /** How close Gary has to be to spot the hanging beehive and want honey. [50, 800] */
  lureRadius: 310,
  /** Default height above the trail where the beehive hangs. [60, 240] */
  hangHeight: 105,
  /** How close Gary stands beneath the hive to reach up and poke it. [10, 80] */
  underRange: 32,
  /** How long Gary pokes the beehive before the angry bee swarm pours out. [300, 3000] */
  pokeMs: 950,
  /** How fast Gary sprints uphill in blind panic while chased by bees. [1.5, 6] */
  panicSpeed: 3.6,
  /** How fast the buzzing bee swarm chases after Gary. [1.5, 6] */
  swarmSpeed: 3.75,
  /** How long sustained bee stinging takes to kill Gary. [1000, 8000] */
  stingMs: 3200,
  /** How close the swarm has to stay to Gary to sting him. [20, 140] */
  stingRadius: 52,
  /** How far the swarm chases Gary before giving up if he gets flung far away. [150, 1200] */
  maxChaseDist: 750,
  /** Effective size of the bee swarm for catching gusts. [20, 160] */
  swarmSize: 55,
  /** A gust stronger than this (at the swarm) scatters the bees and calms Gary. [0, 14] */
  gustScatter: 4.5,
  /** How far a sky boulder's landing knocks down a hanging beehive early. [30, 300] */
  boulderKnockRadius: 150,
  /** Minimum bee-panic sprint duration (ms) before a Bee Sabotage gust awards turbo hyped carryover. [200, 2500] */
  turboMinPanicMs: 700,
  /** How long Gary keeps hyped speed carryover after surfing bee panic into a Bee Sabotage, in ms. [500, 5000] */
  turboHypedMs: 2200,
};

export const CHASM = {
  /** How close he has to be to notice the shiny coin. [50, 800] */
  lureRadius: 380,
  /** How high he jumps when he leaps through the rope bridge. [0, 10] */
  jumpVelocity: 4.5,
  /** How long he can pass through the bridge after deciding to jump. [100, 2000] */
  phaseMs: 700,
  /** Spikes kill him when he gets this close to the pit floor. [0, 40] */
  spikeDepth: 16,
  /** How long a Sky Boulder dropped over the chasm buries the shiny coin so Gary ignores it. [2000, 16000] */
  coinBuryMs: 8500,
};

export const BOULDERS = {
  /** Extra gap between rock edges that a sky impact can smash across. [0, 120] */
  smashReach: 45,
  /** How close a rolling boulder has to be for him to want to catch it. Further = earlier warning ("?"). [50, 800] */
  lureRadius: 490,
  /** He only chases boulders moving faster than this. [0, 5] */
  chaseMinSpeed: 1.2,
  /** A boulder coming at him faster than this flattens him. Slower ones just shove him. [0.5, 10] */
  lethalSpeed: 3,
  /** Within this distance (beyond the boulder's edge) he counts as "in danger". [10, 200] */
  dangerDistance: 70,
  /** A boulder rolling at him that will arrive within this long counts as danger, even if he hasn't seen it. [0, 3000] */
  dangerMs: 900,
  /** Smallest rolling boulder (radius). [8, 40] */
  minRadius: 18,
  /** Biggest rolling boulder (radius). [8, 50] */
  maxRadius: 30,
  /** Speed a boulder starts rolling downhill at. [0, 8] */
  rollSpeed: 2,
  /** Delay between entering a boulder slope and the first boulder. [0, 6000] */
  firstDelayMs: 1500,
  /** How heavy rolling boulders are (heavier = harder to stop with gusts). [0.001, 0.02] */
  density: 0.005,
  /** Boulders older than this disappear. [5000, 120000] */
  lifetimeMs: 30000,
  /** Boulders only start once he's at least this far below where they come from, so none land on or behind him. [0, 600] */
  spawnClearance: 150,
  /** A boulder slower than this is just a rock: it can't flatten him, however he bumps into it. [0, 5] */
  restSpeed: 1.5,
  /** A boulder from the sky hitting another boulder, or any boulder hitting your pillar, faster than this smashes to gravel. [0, 15] */
  smashSpeed: 3,
  /** A boulder that's been lying still this long crumbles away, so nothing parks in Gary's path. [300, 60000] */
  crumbleMs: 1500,
  /** Default finite number of boulders a slope spawns per encounter pass so slow players get a passage window. [1, 15] */
  defaultMaxSpawns: 5,
  /** Per-tick horizontal velocity multiplier inside a gravel rock-catch pocket so spent boulders roll to a stop and crumble. [0.7, 0.99] */
  catchDrag: 0.88,
};

export const SNOWBALL = {
  /** Starting radius of a freshly spawned Growing Snowball. [10, 26] */
  minRadius: 16,
  /** Maximum radius a Growing Snowball can reach as it rolls downhill. [28, 64] */
  maxRadius: 44,
  /** Radius above which a fast snowball flattens Gary instead of playfully bonking him. [18, 36] */
  lethalRadius: 24,
  /** Radius gained per pixel rolled downhill over snow. [0.01, 0.15] */
  growthPerPx: 0.045,
  /** Speed a freshly spawned snowball starts rolling downhill at. [0.5, 8] */
  rollSpeed: 1.8,
  /** Density of snowballs (lighter than stone so small ones blow back easily). [0.001, 0.015] */
  density: 0.0028,
  /** How close a rolling snowball has to be for Gary to want to hug it. [100, 800] */
  lureRadius: 650,
  /** Snowballs slower than this aren't alluring to Gary. [0, 5] */
  chaseMinSpeed: 1.0,
  /** Closing speed above which a full-grown snowball snowballs Gary. [0.5, 10] */
  lethalSpeed: 2.6,
  /** Speed below which a snowball counts as resting and starts crumbling. [0, 5] */
  restSpeed: 1.3,
  /** Distance beyond a snowball's edge where Gary counts as in danger. [10, 200] */
  dangerDistance: 75,
  /** ETA window (ms) in which an incoming snowball counts as danger. [0, 3000] */
  dangerMs: 950,
  /** Delay after entering a snowball slope before the first snowball drops. [0, 6000] */
  firstDelayMs: 1200,
  /** Maximum lifetime of a snowball in ms before melting away. [5000, 120000] */
  lifetimeMs: 32000,
  /** Clearance uphill of Gary required before spawning a snowball. [0, 600] */
  spawnClearance: 160,
  /** How long a stopped snowball sits before crumbling into snow dust. [300, 60000] */
  crumbleMs: 1600,
  /** Impact speed needed for a pillar or sky boulder to smash a snowball. [0, 15] */
  smashSpeed: 2.8,
  /** Extra gust push multiplier on freshly spawned small snowballs (scales down as they grow). [1, 5] */
  gustPushSmall: 2.5,
  /** How long Gary rolls trapped inside a big snowball before being crushed, in ms. [800, 4500] */
  encaseMs: 1400,
  /** Gust strength needed to shatter an encasing snowball open and pop Gary free. [2, 14] */
  encaseBustGust: 5.5,
  /** Radius growth per px rolled on a mounted loose-snow Growing Snowball ride. [0.01, 0.15] */
  patchGrowthPerPx: 0.048,
  /** Maximum radius of a mounted loose-snow ride before destabilizing and crashing. [30, 70] */
  patchMaxRadius: 46,
  /** Minimum forward speed (px/tick) of a mounted snowball roll on flat or downhill snow. [2, 8] */
  patchMinSpeed: 3.6,
  /** Maximum forward speed (px/tick) of a mounted snowball roll down steep slopes. [4, 14] */
  patchMaxSpeed: 8.6,
  /** Growth fraction (0..1) where Gary begins windmilling arms to telegraph imminent destabilization. [0.4, 0.9] */
  patchWobbleAt: 0.62,
  /** Time (ms) Gary wobbles at max snowball size before a lethal crash if not bailed out. [600, 3000] */
  patchCrashGraceMs: 1300,
  /** Gust strength needed to bail Gary cleanly off a mounted snowball with forward momentum. [1.5, 10] */
  patchBailGust: 3.2,
};

export const AVALANCHE = {
  /** Ridge cracking warning duration before the avalanche front releases, in ms (must stay >= 1200). [1200, 3000] */
  telegraphMs: 1950,
  /** Base horizontal flow speed of the avalanche front along gentle snow, in px/tick. [1.5, 8] */
  baseSpeed: 3.6,
  /** Extra flow speed gained on steep downhill slopes, in px/tick. [0, 6] */
  slopeGain: 2.8,
  /** Speed lost per tick once the avalanche runs onto flat or uphill snow. [0.005, 0.08] */
  uphillDrain: 0.025,
  /** Radius of each readable, divertible snow mass along the avalanche front, in px. [14, 34] */
  massRadius: 22,
  /** Horizontal skim window ahead of the front that grants a forward powder boost. [20, 120] */
  skimWindowPx: 68,
  /** Forward speed boost added when skimming the leading edge of an avalanche. [0.5, 4] */
  skimPushVx: 1.6,
};

export const CORNICE = {
  /** Time from Gary's first footstep on a cracked snow cornice until local shear drop, in ms. [600, 3000] */
  crackMs: 1150,
  /** How long a sheared snow cornice takes to drift back cleanly, in ms. [2000, 12000] */
  rebuildMs: 5000,
  /** Thickness of the overhanging snow cornice lip, in px. [10, 32] */
  thickness: 16,
};

export const GEYSER = {
  /** Total deterministic cycle period of a Hot-Spring Geyser, in ms. [2500, 12000] */
  periodMs: 5200,
  /** Rumble and bubbling telegraph before each eruption, in ms (must stay >= 1200). [1200, 3500] */
  telegraphMs: 1600,
  /** Duration of the active vertical steam-water jet, in ms. [400, 3000] */
  eruptMs: 1100,
  /** Vertical height of the erupting geyser jet, in px. [120, 420] */
  jetHeight: 260,
  /** Half-width of the active geyser vent and jet column, in px. [18, 70] */
  ventHalfWidth: 34,
  /** How close Gary has to be to spot the warm bubbles and walk over. [100, 700] */
  lureRadius: 340,
  /** How close to the vent centre Gary stands to warm his hands. [10, 80] */
  underRange: 28,
  /** Upward launch speed when the geyser erupts beneath Gary (lethal fall if un-arrested). [9, 26] */
  launchVy: 17.2,
  /** Gentle forward push applied during a geyser launch (enables aerial skips). [0, 6] */
  launchVx: 1.6,
  /** Distance from the vent where Gary counts as in danger during rumble/eruption. [40, 300] */
  dangerDistance: 120,
  /** How long Gary balances wildly atop an erupting geyser plume before launching off the peak, in ms. [200, 1200] */
  rideMs: 650,
  /** Peak height fraction of jetHeight where Gary bobs atop an erupting fountain column. [0.5, 1.0] */
  rideHeightRatio: 0.88,
  /** Half-width of the narrower scalding core jet (vs useful lifting outer steam plume), in px. [10, 36] */
  coreHalfWidth: 18,
  /** Half-width of the useful outer lifting steam plume that preserves horizontal speed, in px. [30, 100] */
  outerHalfWidth: 56,
  /** Upward lift per tick inside the useful outer steam plume. [0.2, 1.5] */
  outerLiftAccel: 0.68,
  /** Maximum upward speed gained from the useful outer steam plume. [5, 16] */
  outerMaxVy: 10.6,
};

export const CHOMPER = {
  /** How close Gary has to be to spot the glowing jungle berry and walk over. [100, 700] */
  lureRadius: 320,
  /** Horizontal distance at which the Chomper Plant winds up its jaws to bite Gary. [20, 100] */
  biteRange: 48,
  /** Jaw-quiver telegraph before the Chomper snaps shut, in ms. [400, 2500] */
  windupMs: 950,
  /** Duration of the active snap bite window, in ms. [100, 800] */
  snapMs: 240,
  /** Brief recovery chew after snapping before returning to idle, in ms. [300, 2500] */
  chewMs: 900,
  /** Distance within which a falling or rolling boulder clogs the Chomper's jaws. [24, 140] */
  clogRadius: 64,
  /** How long a boulder-clogged Chomper comically chews the rock and stays harmless, in ms. [1500, 15000] */
  cloggedMs: 6000,
  /** Gust strength needed to blast the Chomper's jaws shut and stun it briefly. [1, 14] */
  gustStun: 4.5,
  /** How long a gust-stunned Chomper keeps its jaws clamped shut, in ms. [600, 8000] */
  stunMs: 2500,
  /** Distance from the Chomper where Gary counts as in danger (for earning shrines). [40, 300] */
  dangerDistance: 120,
  /** Tug-of-war reel duration after the Chomper vine snatches Gary before the jaws snap shut, in ms. [500, 2200] */
  reelMs: 1050,
  /** Horizontal reach of the Chomper vine tongue when Gary leans in for the berry, in px. [30, 110] */
  snatchRange: 64,
  /** Elastic launch horizontal speed when a timed Gust or Tether breaks Gary free from high tongue tension. [4, 14] */
  elasticLaunchVx: 7.4,
  /** Elastic launch upward speed when a timed Gust breaks Gary free from high tongue tension. [5, 16] */
  elasticLaunchVy: 9.8,
};

export const BLOWHOLE = {
  /** Default vertical height of a Volcanic Blowhole thermal column, in px. [240, 560] */
  height: 410,
  /** Default full cycle period of a Volcanic Blowhole, in ms. [3200, 12000] */
  periodMs: 5800,
  /** Fissure glow and rumble telegraph before eruption, in ms (must stay >= 1200). [1200, 3500] */
  telegraphMs: 1500,
  /** Sustained eruption duration for high aerial lifts and Tether links, in ms. [1000, 4000] */
  eruptMs: 2100,
  /** Half-width of the glowing scalding core inside a Volcanic Blowhole, in px. [12, 42] */
  coreHalfWidth: 30,
  /** Half-width of the wide sustained lifting outer thermal plume, in px. [45, 130] */
  outerHalfWidth: 82,
  /** Sustained upward lift acceleration per tick inside the safe outer plume. [0.25, 1.6] */
  outerLiftAccel: 0.78,
  /** Maximum upward climb speed inside the Volcanic Blowhole outer plume. [6, 16] */
  outerMaxVy: 11.4,
};

export const LAVA = {
  /** How close Gary has to be to spot a molten lava pit and want "warm soup". [100, 700] */
  lureRadius: 300,
  /** Distance from a lava pit rim where Gary counts as in danger. [40, 300] */
  dangerDistance: 110,
  /** Rumble and dotted-arc telegraph before a Lava Vent fires a magma bomb, in ms. [1200, 3500] */
  ventTelegraphMs: 1500,
  /** Default time between consecutive Lava Bomb volleys while Gary is in range, in ms. [2500, 12000] */
  ventPeriodMs: 4800,
  /** Radius of a lobbed magma bomb rock, in px. [10, 32] */
  bombRadius: 16,
  /** Physical density of a lobbed magma bomb (light enough for Gust or Halo Tether). [0.001, 0.015] */
  bombDensity: 0.004,
  /** Closing speed above which a magma bomb toasts Gary on impact. [0.5, 10] */
  bombLethalSpeed: 2.8,
  /** Target flight time for a lobbed magma bomb arc, in ms. [800, 3000] */
  bombFlightMs: 1550,
  /** Maximum lifetime of a lobbed magma bomb before cooling away, in ms. [2000, 20000] */
  bombLifetimeMs: 7000,
  /** How close a flying magma bomb has to be for Gary to try to catch it. [100, 700] */
  bombLureRadius: 340,
  /** Distance from an airborne magma bomb where Gary counts as in danger. [30, 220] */
  bombDangerDistance: 95,
  /** Mid-air intercept reach for a Sky Boulder smashing a magma bomb (Meteor Catch). [24, 150] */
  bombSmashRadius: 64,
  /** Brief rim toe-dip beat before Gary steps straight into molten lava, in ms. [200, 1500] */
  toeDipMs: 600,
  /** How long a Sky Boulder dropped into lava forms a floating basalt stepping stone, in ms. [1200, 6000] */
  crustDurationMs: 2800,
  /** Walkable width of a floating basalt stepping stone on lava, in px. [40, 110] */
  crustWidth: 68,
  /** How long a landed magma bomb leaves a sizzling molten splat on the trail, in ms. [1500, 8000] */
  puddleDurationMs: 3600,
  /** Horizontal half-width of a temporary molten splat left by a landed magma bomb, in px. [18, 60] */
  puddleRadius: 34,
  /** Default finite number of bombs a lava vent fires per encounter pass before pausing. [1, 12] */
  defaultMaxSpawns: 4,
};

export const BRIDGE = {
  /** How long a Crumbling Basalt Bridge shakes and cracks after Gary steps on it before collapsing, in ms. [400, 3500] */
  collapseMs: 1250,
  /** How long a collapsed Crumbling Basalt Bridge takes to rebuild cleanly, in ms. [1500, 15000] */
  rebuildMs: 4500,
  /** Thickness of the walkable basalt bridge deck, in px. [8, 32] */
  deckThickness: 14,
};

export const MOVING_PLATFORM = {
  /** Default oscillation cycle duration for Counterweight Stone Elevators and Gondolas, in ms. [2000, 14000] */
  periodMs: 5600,
  /** Default deck thickness of a moving platform slab, in px. [12, 36] */
  thickness: 22,
};

export const ROTATING_SLAB = {
  /** Default oscillation or turn period of a Rotating Temple Slab, in ms. [2400, 14000] */
  periodMs: 6400,
  /** Default thickness of a Rotating Temple Slab, in px. [16, 40] */
  thickness: 24,
  /** Minimum distance from the axle pivot for a rotational edge launch (prevents pivot jitter), in px. [20, 90] */
  minLaunchRadius: 48,
  /** Maximum upward launch speed imparted by a rising rotating stone slab edge. [5, 16] */
  maxLaunchVy: 11.2,
  /** Cooldown between rotational edge launches from the same slab, in ms. [250, 1500] */
  launchCooldownMs: 520,
};

export const SUN_PENDULUM = {
  /** How close Gary has to be to spot a swinging Sun-Dial Pendulum and want a ride. [200, 650] */
  lureRadius: 430,
  /** Default full swing period of a Giant Sun-Dial Pendulum, in ms. [1800, 9000] */
  periodMs: 4200,
  /** Default half-angle swing amplitude in radians (~52 deg). [0.3, 1.35] */
  maxAngle: 0.92,
  /** Default radius of the golden sun-disc bob, in px. [26, 68] */
  bobRadius: 42,
  /** Angular speed above which an unfrozen swinging pendulum violently flings/flattens Gary. [0.002, 0.05] */
  lethalOmega: 0.0045,
  /** How close Gary must be to a swinging pendulum to count as in danger. [50, 260] */
  dangerDistance: 135,
  /** Knockback launch speed when an unfrozen Sun-Dial Pendulum smacks Gary. [6, 20] */
  hitLaunchSpeed: 13.5,
  /** Extra angular whip speed added per Kinetic Bank hit when Chrono pops. [0.01, 0.12] */
  bankWhipOmega: 0.036,
  /** How long Gary clings joyfully to a slow Sun-Dial Pendulum rim before slipping off, in ms. [600, 3500] */
  clingMs: 1850,
  /** Eager upward hop velocity when Gary tries to grab a passing Sun-Dial Pendulum. [2, 10] */
  grabHopVy: 5.2,
  /** How long a strong Gust or Sky Boulder shockwave stalls an unfrozen Sun-Dial Pendulum, in ms. [600, 3000] */
  stallMs: 1900,
  /** Minimum Gust strength needed to stall an unfrozen Sun-Dial Pendulum swing. [2, 10] */
  gustStallStrength: 4.2,
};

export const SOLAR_PRISM = {
  /** Default sweep cycle duration of a Sweeping Solar Prism beam, in ms. [2400, 12000] */
  periodMs: 5400,
  /** Default maximum raycast reach of the golden solar heat beam, in px. [180, 900] */
  range: 460,
  /** Half-width of the scorching laser beam for Gary hit detection, in px. [6, 28] */
  beamHalfWidth: 16,
  /** Sizzle grace time before sustained exposure scorches Gary, in ms (allows reactive Earth pillar Eclipse saves). [120, 900] */
  scorchMs: 340,
  /** Distance from an active solar beam where Gary counts as in danger. [40, 220] */
  dangerDistance: 95,
  /** Cooldown between ECLIPSE! synergy awards on the same prism, in ms. [1000, 10000] */
  eclipseCooldownMs: 3200,
  /** Comedic sizzle grace time when Gary stops to sunbathe in a Solar Prism spotlight, in ms. [300, 2200] */
  sunbatheScorchMs: 560,
};

export const DUST_DEVIL = {
  /** Default patrol speed of a swirling desert Dust Devil, in px per tick. [0.3, 4] */
  patrolSpeed: 1.05,
  /** Default core capture radius of a Dust Devil funnel, in px. [24, 90] */
  radius: 42,
  /** Vertical height of the swirling Dust Devil wind funnel, in px. [80, 280] */
  height: 165,
  /** How close Gary has to be to spot the spinning sand funnel. [100, 700] */
  lureRadius: 340,
  /** Distance from the Dust Devil core where Gary counts as in danger. [40, 260] */
  dangerDistance: 120,
  /** Violent backward horizontal launch when Gary blindly walks into a Dust Devil. [2, 16] */
  flingVx: 7.4,
  /** Violent upward launch when Gary blindly walks into a Dust Devil (lethal splat risk). [8, 24] */
  flingVy: 15.6,
  /** Minimum Sunset Sprint Zeal to convert an uphill Dust Devil entry into a controlled Dust Surf. [0.2, 0.9] */
  surfMinZeal: 0.5,
  /** Window after a forward Gust during which entering a Dust Devil triggers Dust Surf, in ms. [200, 2000] */
  surfGustWindowMs: 950,
  /** Controlled forward launch speed on a Dust Surf aerial skip. [4, 14] */
  surfLaunchVx: 7.4,
  /** Controlled upward launch speed on a Dust Surf aerial skip. [6, 18] */
  surfLaunchVy: 12.4,
  /** Cooldown between launches from the same Dust Devil, in ms. [300, 3000] */
  launchCooldownMs: 900,
  /** Swirling vortex orbit duration before a Dust Devil violently ejects Gary, in ms. [400, 2500] */
  orbitMs: 1050,
  /** Horizontal spiral orbit radius while Gary spins inside a Dust Devil funnel, in px. [12, 60] */
  orbitRadius: 28,
};

export const QUICKSAND = {
  /** How close Gary has to be to spot the warm Quicksand Pit. [100, 700] */
  lureRadius: 310,
  /** Distance from the rim of a Quicksand Pit where Gary counts as in danger. [40, 260] */
  dangerDistance: 110,
  /** Time in ms until Gary fully sinks under the sand if not rescued. [1500, 8000] */
  sinkMs: 3200,
  /** Horizontal drag multiplier each tick while wading in Quicksand (lower = stickier). [0.5, 0.98] */
  dragX: 0.78,
  /** Vertical drag multiplier each tick while sinking in Quicksand. [0.5, 0.98] */
  dragY: 0.82,
  /** Maximum downward sinking pull per tick in Quicksand. [0.05, 1.5] */
  sinkPull: 0.24,
  /** Gary's walking speed factor while trudging through Quicksand. [0.1, 0.8] */
  wadeFactor: 0.32,
  /** Sink fraction (0..1) above which a rescue counts as a Clutch Save. [0.4, 0.95] */
  clutchSinkLevel: 0.72,
  /** Grace period after Gust/Tether/Nimbus so rescues lift Gary cleanly out of sand, in ms. [100, 1500] */
  rescueGraceMs: 480,
  /** Sink speed multiplier while Gary stubbornly yanks on the buried golden relic. [1.0, 2.2] */
  tugBoostFactor: 1.35,
  /** Brief delighted speed-hop boost when Chrono solidifies Quicksand and pops the relic free, in ms. [800, 4500] */
  relicPopHypedMs: 2200,
};

export const RUBBER_STAMP = {
  /** Full stamp cycle period between slams, in ms. [2800, 10000] */
  periodMs: 5200,
  /** Pulsing floor target telegraph before a Cosmic Rubber Stamp slams down, in ms (must stay >= 1200). [1200, 3200] */
  telegraphMs: 1380,
  /** How long a Cosmic Rubber Stamp rests down on the marble floor before retracting, in ms. [400, 2600] */
  downMs: 1150,
  /** How long an Earth-propped Cosmic Rubber Stamp stays jammed open, in ms. [1500, 6500] */
  jamMs: 3600,
  /** Default walkable/crushing width of a Cosmic Rubber Stamp head, in px. [60, 180] */
  headWidth: 112,
  /** Default vertical hover clearance above the marble deck, in px. [120, 320] */
  hoverHeight: 195,
  /** How close Gary has to be to spot the bright red DENIED floor target. [100, 600] */
  lureRadius: 310,
  /** Distance from the target zone where Gary counts as in danger (for shrines). [40, 240] */
  dangerDistance: 120,
};

export const SOUL_TUBE = {
  /** How long Gary clings to the brass rim before getting slurped into the Pneumatic Soul-Tube, in ms (>= 1200). [1200, 3000] */
  clingMs: 1420,
  /** Animated travel time while Gary zips through the translucent glass sky-pipe, in ms. [350, 1600] */
  zipMs: 680,
  /** Suction intake capture radius around the brass mouth, in px. [32, 110] */
  intakeRadius: 56,
  /** How long the Brass Diverter stays flipped to EXPRESS UP after a Boulder or Gust hit, in ms. [3000, 16000] */
  diverterHoldMs: 9500,
  /** Launch speed when fired out the EXPRESS UP nozzle (px/tick). [6, 18] */
  expressSpeed: 12.6,
  /** Launch speed when ejected out the REJECT nozzle (px/tick). [5, 16] */
  rejectSpeed: 9.8,
  /** How close Gary has to be to spot the gleaming brass suction intake. [100, 600] */
  lureRadius: 300,
  /** Distance from the intake where Gary counts as in danger. [40, 240] */
  dangerDistance: 115,
};

export const HALL_MONITOR = {
  /** Default patrol hover speed of a Winged Hall Monitor, in px/tick. [0.4, 3.5] */
  patrolSpeed: 1.3,
  /** Whistle + velvet-rope windup telegraph before evicting Gary, in ms (>= 1200). [1200, 3000] */
  whistleMs: 1360,
  /** How long a Boulder-bonked or pillar-stunned Hall Monitor spins its halo dizzy, in ms. [1200, 7000] */
  dazeMs: 3600,
  /** Horizontal eviction punt speed applied to Gary (backwards), in px/tick. [4, 16] */
  puntVx: 11.8,
  /** Upward eviction punt speed applied to Gary, in px/tick. [4, 15] */
  puntVy: 7.4,
  /** Hover collision radius of the cherub-bouncer, in px. [20, 48] */
  radius: 28,
  /** How close Gary has to be to trot toward the winged bouncer for a high-five. [100, 600] */
  lureRadius: 340,
  /** Distance from the Hall Monitor where Gary counts as in danger. [40, 240] */
  dangerDistance: 155,
};

export const STARLIGHT_DOME = {
  /** Fraction of normal gravity felt inside a Zero-G Starlight Dome (0.16 = dreamy 16% gravity). [0.05, 0.5] */
  gravityScale: 0.16,
  /** Gentle horizontal velocity damping per tick inside the Zero-G dome. [0.95, 1] */
  airDrag: 0.992,
  /** Gentle upward/sideways buoyancy speed cap inside Zero-G, in px/tick. [4, 16] */
  maxFloatSpeed: 10.5,
  /** Default dome radius in px. [120, 360] */
  radius: 210,
  /** How close Gary has to be to marvel at the floating starry dome. [120, 600] */
  lureRadius: 320,
};

export const SUN_FLARE = {
  /** Default full cycle period of a Nervous Sun Flare, in ms. [2800, 10000] */
  periodMs: 5400,
  /** Rising golden floor-sigil shimmer telegraph before the flare erupts, in ms (>= 1200). [1200, 3200] */
  telegraphMs: 1450,
  /** Sustained active flare duration, in ms. [800, 3200] */
  activeMs: 1550,
  /** Half-width of the vertical solar flare column, in px. [16, 60] */
  halfWidth: 32,
  /** Brief sizzle grace inside an unshielded flare before scorching Gary, in ms. [150, 800] */
  scorchMs: 280,
  /** How close Gary has to be to spot the warm glowing floor sigil. [100, 600] */
  lureRadius: 310,
  /** Distance from the flare column where Gary counts as in danger. [40, 240] */
  dangerDistance: 115,
};

export const UPDRAFT = {
  /** Default horizontal width of a rising Thermal Updraft air column, in px. [40, 180] */
  width: 96,
  /** Default vertical height of a rising Thermal Updraft air column, in px. [120, 480] */
  height: 290,
  /** Upward velocity boost applied each tick inside a Thermal Updraft. [0.15, 1.5] */
  lift: 0.62,
  /** Maximum upward glide speed inside a Thermal Updraft column. [4, 16] */
  maxLiftVy: 9.8,
  /** Gentle uphill forward drift while riding a Thermal Updraft. [0.5, 6] */
  forwardPush: 3.2,
};

export const MUSHROOM = {
  /** Default cap radius of a bouncy Giant Jungle Mushroom, in px. [20, 64] */
  radius: 36,
  /** Upward launch speed when Gary bounces off a Giant Jungle Mushroom cap. [6, 20] */
  bounceVy: 13.6,
  /** Minimum uphill horizontal speed imparted by a Giant Jungle Mushroom bounce. [2, 10] */
  bounceVx: 5.2,
  /** Small upward hop speed when a grounded, unassisted Gary walks into a Jungle Mushroom cap. [3, 10] */
  walkHopVy: 7.4,
  /** Small uphill forward speed when a grounded, unassisted Gary hops over a Jungle Mushroom cap. [1.5, 6] */
  walkHopVx: 4.2,
  /** Cooldown between bounces on the same Jungle Mushroom, in ms. [150, 1000] */
  cooldownMs: 320,
};

export const POWDER = {
  /** Impact cushion multiplier for deep snow Powder Drifts (absorbs big ski-jump landings safely). [1.1, 3.0] */
  cushionMult: 1.95,
  /** Gentle horizontal drag factor while trudging slowly through deep snow powder. [0.8, 0.99] */
  walkDrag: 0.93,
};

export const SCREE = {
  /** Gentle downhill gravel/sand tug applied when walking slowly over loose scree slopes. [0, 0.002] */
  slipForce: 0.00016,
};

export const STORM = {
  /** How close he has to be to notice the sparkles in the storm cloud. [50, 800] */
  lureRadius: 320,
  /** How high the cloud hangs above the ground. [80, 500] */
  cloudHeight: 230,
  /** How big the cloud is: a gust anywhere on it counts. [0, 200] */
  cloudSize: 60,
  /** He counts as standing under the cloud within this distance of its middle. [5, 100] */
  underRange: 24,
  /** How long he has to stand under it, reaching up, before the lightning strikes. [300, 8000] */
  chargeMs: 2000,
  /** The bolt hits the tallest thing within this distance of the cloud's middle (put your lightning rod in here). [20, 300] */
  strikeRange: 110,
  /** How far above his body his raised hands reach. A lightning rod has to stick up higher than this. [0, 80] */
  handReach: 52,
  /** After a bolt, how long the cloud rumbles before it sparkles again. [1000, 30000] */
  rechargeMs: 9000,
  /** A gust stronger than this (where it hits the cloud) blows the cloud apart. [0, 14] */
  gustScatter: 5,
  /** How long a blown-apart cloud takes to gather again. [1000, 30000] */
  scatteredMs: 9000,
  /** Faith refunded when an Earth pillar catches a lightning bolt as a lightning rod. [0, 40] */
  rodFaithRefund: 14,
  /** How long Gary gets a static-charged Hyped sprint boost after a nearby lightning-rod catch, in ms. [0, 5000] */
  rodHypedMs: 2600,
};

/** Maximum player power inputs stored in an Official Sunset Sprint replay payload. */
export const SPRINT_REPLAY_MAX_INPUTS = 4000;

export const ENERGY = {
  /** Size of the Faith bar. [20, 300] */
  max: 100,
  /** How fast Faith refills, per second. [0, 60] */
  regenPerSec: 14,
};

export const POWERS = {
  earth: {
    /** Faith cost of raising a pillar. [0, 100] */
    cost: 26,
    /** Pillar width. [10, 120] */
    width: 44,
    /** Shortest pillar. [10, 200] */
    minHeight: 50,
    /** Tallest pillar (restart to apply). [100, 600] */
    maxHeight: 340,
    /** Rumble before the pillar comes up. [0, 1500] */
    windupMs: 280,
    /** How fast it rises (px per second). [100, 2000] */
    riseSpeed: 600,
    /** How long it stays up. [500, 15000] */
    holdMs: 5000,
    /** How fast it sinks back down (px per second). [20, 600] */
    sinkSpeed: 140,
    /** How many pillars can be up at once; the oldest sinks to make room. [1, 8] */
    maxActive: 3,
    /** Being shoved up by a rising pillar can't kill him for this long. [0, 1000] */
    liftGraceMs: 280,
    /** Upward springboard pop when a rising Earth pillar vaults Gary from underneath. [4, 14] */
    liftUpVel: 8.2,
    /** Gentle forward hop boost when a rising Earth pillar lifts an uphill-moving Gary. [0, 5] */
    liftForwardBoost: 2.6,
  },
  gust: {
    /** Faith cost of any gust. [0, 50] */
    baseCost: 8,
    /** Extra Faith cost per point of gust strength. [0, 5] */
    costPerStrength: 1.2,
    /** How big an area a gust affects. [30, 400] */
    radius: 150,
    /** Strongest possible gust. [2, 30] */
    maxStrength: 14,
    /** How much strength each pixel of drag adds. [0.01, 0.3] */
    strengthPerPx: 0.065,
    /** Minimum time between gusts. [0, 2000] */
    cooldownMs: 250,
    /** Hits right after a gust can't kill him for this long (so the gust itself isn't the hit). [0, 1000] */
    impactGraceMs: 120,
    /** How much harder gusts push boulders than their weight alone allows, so wind can stop one or pop it over Gary. [1, 5] */
    boulderPush: 1.6,
  },
  boulder: {
    /** Faith cost of dropping a boulder. [0, 100] */
    cost: 35,
    /** Size of your boulders (radius). [8, 60] */
    radius: 26,
    /** Delay between pressing the key and the boulder appearing. [0, 2000] */
    windupMs: 150,
    /** How heavy your boulders are. [0.001, 0.03] */
    density: 0.006,
    /** How high above the ground your boulders appear. [100, 1000] */
    dropHeight: 520,
    /** Speed your boulders start falling at. With windupMs and dropHeight, sets how long one takes to land
     *  (about 0.5 s now): it has to beat a rolling boulder to Gary. [0, 30] */
    dropSpeed: 18,
  },
  nimbus: {
    /** Faith cost of conjuring a Nimbus Cloud cushion. [0, 100] */
    cost: 20,
    /** Width of the springy Nimbus Cloud cushion. [40, 150] */
    width: 84,
    /** Thickness of the Nimbus Cloud cushion bounce zone. [12, 50] */
    height: 26,
    /** Brief poof-in windup before the cloud becomes bouncy, in milliseconds. [0, 600] */
    windupMs: 90,
    /** How long a Nimbus Cloud stays bouncy before dissolving, in milliseconds. [1000, 12000] */
    holdMs: 4500,
    /** Gentle dissolve fade-out time after hold expires, in milliseconds. [50, 1000] */
    dissolveMs: 350,
    /** Maximum active Nimbus Clouds at once; casting another dissolves the oldest. [1, 5] */
    maxActive: 2,
    /** Upward bounce speed when Gary lands on a Nimbus Cloud. [4, 20] */
    upVel: 10.8,
    /** Slight uphill forward boost given to Gary on a Nimbus bounce. [0, 8] */
    forwardBias: 2.8,
    /** Impact grace after a Nimbus bounce so the boing itself never hurts Gary, in ms. [100, 1000] */
    bounceGraceMs: 300,
    /** Minimum time before the same body bounces again on the same Nimbus Cloud, in ms. [50, 500] */
    bounceCooldownMs: 160,
    /** Window after a Nimbus bounce during which a forward gust triggers Alley-Oop, in ms. [200, 1500] */
    alleyOopWindowMs: 650,
    /** Bonus forward speed surge granted by an Alley-Oop gust after a Nimbus bounce. [0, 8] */
    alleyOopSurgeX: 3.2,
    /** Zeal burst awarded in Sunset Sprint for a clean Nimbus Alley-Oop. [0, 0.6] */
    alleyOopZealBonus: 0.24,
    /** Horizontal momentum boost multiplier when Ice Surfing onto a Nimbus Cloud. [1, 1.8] */
    surfLaunchMult: 1.22,
  },
  tether: {
    /** Faith cost of casting a Halo Tether anchor. [5, 60] */
    cost: 22,
    /** Maximum active Halo Tether anchors at once; casting another dissolves the previous one. [1, 3] */
    maxActive: 1,
    /** Brief shimmer windup before the Halo Tether arms to latch, in ms. [0, 400] */
    windupMs: 90,
    /** How long an unlatched Halo Tether waits in mid-air before dissolving, in ms. [800, 5000] */
    armMs: 2200,
    /** Maximum time a latched swing lasts before releasing cleanly, in ms. [600, 4000] */
    latchHoldMs: 1650,
    /** Gentle dissolve fade-out time after release or expiry, in ms. [80, 800] */
    dissolveMs: 260,
    /** Capture radius from anchor to Gary or a moveable hazard, in px. [100, 420] */
    latchRadius: 260,
    /** Spring pull acceleration toward the anchor when stretched beyond rest length. [0.15, 1.5] */
    pullAccel: 0.58,
    /** Initial upward and anchorward yoink velocity when latching onto Gary. [1, 10] */
    yoinkUpVel: 4.2,
    /** Tangential momentum preserved each tick while swinging on the Halo Tether. [0.9, 1.0] */
    swingTangentialKeep: 0.985,
    /** Forward swing angle (degrees) past the anchor where Gary auto-releases cleanly uphill. [15, 75] */
    apexReleaseAngleDeg: 42,
    /** Brief gentle-landing impact grace granted on a clean Halo Tether release, in ms. [100, 1500] */
    releaseGraceMs: 550,
    /** Extra forward horizontal speed burst on a Slingshot (Tether + Gust) combo. [1, 12] */
    slingshotSurgeX: 5.6,
    /** Upward lift velocity granted on a Slingshot (Tether + Gust) combo. [0, 8] */
    slingshotUpVel: 2.6,
    /** Extra Zeal awarded in Sunset Sprint for a clean Slingshot combo. [0, 0.5] */
    slingshotZealBonus: 0.24,
    /** Time window between a Nimbus bounce and Halo Tether latch (in either order) for Trapeze, in ms. [300, 2500] */
    trapezeWindowMs: 1200,
  },
  chrono: {
    /** Faith cost of conjuring a Chrono Bubble stasis dome. [5, 60] */
    cost: 26,
    /** Radius of the Chrono Bubble temporal freeze dome, in px. [70, 240] */
    radius: 135,
    /** Brief snappy materialize windup before temporal freeze locks in, in ms. [0, 400] */
    windupMs: 90,
    /** Active stasis duration before the Chrono Bubble automatically shatters, in ms. [800, 6000] */
    durationMs: 2600,
    /** Visual shatter and fade-out duration when a Chrono Bubble pops, in ms. [80, 600] */
    dissolveMs: 240,
    /** Maximum active Chrono Bubbles at once; recasting immediately shatters the existing dome early. [1, 3] */
    maxActive: 1,
    /** Multiplier on Gust impulse banked into a Chrono-frozen projectile. [0.5, 3] */
    bankForceScale: 1.35,
    /** Impulse banked when a Sky Boulder impacts or shockwaves a Chrono-frozen projectile. [4, 24] */
    bankBoulderImpulse: 14,
    /** Maximum launch velocity (px per tick) when a Kinetic-Banked projectile unfreezes. [8, 40] */
    maxBankSpeed: 24,
    /** Sunset Sprint Zeal burst when Gary dashes through an active Chrono Bubble (Slipstream). [0, 0.7] */
    slipstreamZeal: 0.34,
    /** Crisp uphill speed nudge when Gary slips through an active Chrono Bubble. [0.5, 8] */
    slipstreamSpeedBoost: 2.6,
    /** Faith refunded on the first Slipstream dash through a Chrono Bubble. [0, 30] */
    slipstreamFaithRefund: 8,
  },
};

export const SUMMIT = {
  /** Base length of the playable summit climax before the summary opens, in milliseconds. */
  climaxMs: 4200,
  /** Extra celebration hold after Gary boops the sun before opening the summary, in milliseconds. */
  postBoopMs: 1850,
  /** Hard cap on total summit climax duration even after chained sun-juggle boops, in milliseconds. */
  maxClimaxMs: 7400,
  /** Maximum number of Sun Boop juggles Gary can chain in one climax. */
  maxBoops: 3,
  /** Minimum cooldown between consecutive Sun Boop juggles, in milliseconds. */
  boopCooldownMs: 420,
  /** Extra upward counter-gravity lift per tick while Gary floats off a summit Nimbus moon-bounce. */
  moonBounceLift: 0.22,
  /** Session hitstop after summit combos. Contact poses supply the impact beat while physics keeps running. */
  superBoopHitstopMs: 0,
  /** Height above summit terrain (px) that triggers a Sun Boop or High-Five. */
  boopHeightPx: 185,
  /** Time before Gary performs a solo eager super-hop if not yet flung skyward, in milliseconds. */
  autoJumpMs: 1650,
  /** Minimum flight duration (ms) before a summit ground contact gets a landing performance. [50, 180] */
  landingMinAirMs: 100,
  /** Upward speed (px/tick) that counts as a summit takeoff despite recent ground contact. [1, 4] */
  presentationTakeoffSpeed: 2,
  /** Horizontal distance behind summitX (px) where the invisible victory guardrail sits. */
  guardBackPx: 160,
  /** Horizontal distance past summitX (px) where the rightward victory guardrail sits. */
  guardForwardPx: 260,
};

export const REVIEW = {
  /** Beat this many seconds to earn Speed Demon. [60, 180] */
  speedSeconds: 90,
  /** Shrines required for the Miracle Worker badge. [1, 10] */
  miracleShrines: 4,
  /** Most deaths HR will allow before automatic probation. [0, 10] */
  maxDeaths: 2,
};

export const CHALLENGE = {
  /** How much farther Extra Dumb Gary spots trouble. [1, 1.5] */
  lureFactor: 1.2,
  /** Fraction of thinking time left for Extra Dumb Gary. [0.5, 1] */
  noticeFactor: 0.8,
  /** How much faster Extra Dumb Gary charges. [1, 1.5] */
  chargeFactor: 1.15,
  /** How much harder Clumsy God gusts blow for the same Faith. [1, 2] */
  gustFactor: 1.35,
  /** How much faster Clumsy God rocks fall at launch. [1, 2] */
  speedFactor: 1.4,
  /** How much heavier Clumsy God rocks are. [1, 3] */
  massFactor: 1.8,
  /** Extra kick when Clumsy God sends a body flying. [1, 2] */
  knockbackFactor: 1.4,
  /** Extra upward launch when a Clumsy God Nimbus Cloud bounces Gary. [1, 2] */
  clumsyNimbusFactor: 1.3,
  /** Extra upward launch when a Clumsy God Earth pillar vaults Gary. [1, 2] */
  clumsyEarthFactor: 1.25,
  /** How much faster Turbo Gary walks, climbs and charges. [1, 2.5] */
  turboWalkFactor: 1.42,
  /** Maximum Faith as a fraction of the normal bar under Budget Cuts. [0.3, 1] */
  tightFaithMaxScale: 0.65,
  /** How strongly Moon Boots scales world gravity. [0.2, 1] */
  lowGravityScale: 0.55,
  /** Extra Gold Star multiplier bonus per active Casual waiver (+25% each). [0.05, 1] */
  waiverStarBonus: 0.25,
};

export const FEATHER = {
  /** Downward speed Gary must be falling at before an upward gust counts as an air-catch. [2, 12] */
  minFallSpeed: 5.5,
  /** Minimum upward alignment (-dy) for a gust to count as an air-catch. [0.1, 0.9] */
  minUpDot: 0.35,
  /** How long after catching a fast fall his landing impact is absorbed. [200, 2000] */
  graceMs: 900,
  /** Zeal gained from a successful Feather Landing in Sunset Sprint. [0, 1] */
  zealBonus: 0.25,
};

export const SPRINT = {
  /** How often Sunset Sprint records a ghost position breadcrumb, in milliseconds. [50, 500] */
  ghostSampleMs: 150,
  /** Maximum ghost breadcrumbs kept per Sunset Sprint attempt. [300, 6000] */
  ghostMaxSamples: 3000,
  /** Gary's walking speed multiplier at zero Zeal in Sunset Sprint. [1, 2] */
  baseSpeedFactor: 1.15,
  /** Gary's walking speed multiplier at full Zeal in Sunset Sprint. [1.2, 3.5] */
  maxSpeedFactor: 2.2,
  /** Zeal gained per second of clean uphill movement in Sunset Sprint. [0.02, 0.5] */
  zealGainPerSec: 0.14,
  /** Zeal lost per second while noticing, obsessing, or wading in water. [0.05, 1] */
  zealDecayPerSec: 0.22,
  /** How long Gary can be stuck or stalled before Zeal resets to zero. [100, 1500] */
  stallResetMs: 650,
  /** Instant Zeal bump from an in-stride miracle in Sunset Sprint. [0, 1] */
  miracleZealBoost: 0.35,
  /** How long the brief post-miracle speed surge lasts. [400, 4000] */
  miracleSurgeMs: 1600,
  /** Extra walking speed multiplier during the post-miracle surge. [1, 1.5] */
  miracleSurgeFactor: 1.15,
  /** Maximum Faith regen multiplier bonus at full Zeal in Sunset Sprint. [0, 1] */
  zealFaithBonus: 0.30,
  /** Multiplier on Gary's notice time in Sunset Sprint so he is brisker but still fair. [0.4, 1] */
  noticeFactor: 0.72,
  /** Minimum forward direction component for a gust to count as a Tailwind boost. [0.1, 0.9] */
  tailwindMinDx: 0.45,
  /** Higher daze threshold for forward gusts (and Tailwind in Sunset Sprint). [3, 14] */
  tailwindDazeSpeed: 8.5,
  /** Small Zeal reward for a clean forward Tailwind gust. [0, 0.5] */
  tailwindZealBonus: 0.12,
  /** Brief slapstick ragdoll beat before auto-resetting on an Official Sprint death. [300, 3000] */
  officialDeathMs: 1200,
  /** Minimum gap between Gary's Zeal hype barks. [2000, 20000] */
  barkCooldownMs: 6500,
};

export const SKILL = {
  /** Extra Faith refunded when you save Gary in the last split second. [0, 50] */
  clutchFaithBonus: 18,
  /** How long Gary stays Hyped (faster walk) after a Clutch Save, in ms. [500, 5000] */
  clutchHypedMs: 2200,
  /** Walk speed multiplier while Gary is Hyped after a Clutch Save. [1, 1.6] */
  clutchHypedFactor: 1.28,
  /** Extra Zeal awarded in Sunset Sprint for a Clutch Save. [0, 0.6] */
  clutchZealBonus: 0.25,
  /** Minimum gap between Clutch Save bonuses, in ms. [500, 10000] */
  clutchCooldownMs: 3500,
  /** Rolling boulder ETA (ms) under which a save counts as Clutch. [100, 900] */
  clutchBoulderMs: 420,
  /** Bear distance (px) under which a save counts as Clutch. [25, 140] */
  clutchBearDist: 68,
  /** Charging goat distance (px) under which a save counts as Clutch. [30, 180] */
  clutchGoatDist: 95,
  /** Storm charge fraction (0..1) above which a save counts as Clutch. [0.4, 0.95] */
  clutchStormFraction: 0.72,
  /** Bee sting progress (0..1) above which a save counts as Clutch. [0.4, 0.95] */
  clutchBeeFraction: 0.7,
  /** Drowning progress (0..1) above which a save counts as Clutch. [0.4, 0.95] */
  clutchDrownLevel: 0.72,
  /** Fall speed fraction of lethalImpact above which a non-god-caused fall save counts as Clutch. [0.5, 0.98] */
  clutchFallFactor: 0.78,
  /** Drop below a chasm rim (px) that counts as Clutch. [15, 120] */
  clutchChasmDrop: 38,
  /** Extra Faith/s per Devotion Streak tier (tiers 1..3). [0, 4] */
  devotionRegenPerTier: 1.5,
  /** Devotion Streak needed to reach Divine Flow (Tier 3). [3, 3] */
  devotionTier3: 3,
  /** Faith cost discount fraction at Devotion Tier 3 (Divine Flow). [0, 0.35] */
  devotionTier3Discount: 0.1,
  /** Minimum forward dx component for a shallow gust on ice to start Ice Surfing. [0.3, 0.95] */
  surfMinDx: 0.65,
  /** Maximum |dy| component for a gust on ice to count as a shallow surf push. [0.15, 0.9] */
  surfMaxAbsDy: 0.65,
  /** Minimum gust impulse on Gary to start Ice Surfing. [0.5, 5] */
  surfMinDv: 1.8,
  /** Higher gust daze threshold when starting or chaining an Ice Surf. [4, 14] */
  surfDazeSpeed: 9.5,
  /** How long an Ice Surf glide lasts before refreshing or ending, in ms. [600, 4000] */
  surfDurationMs: 1800,
  /** Maximum horizontal surf speed (px/tick) on ice. [3, 9] */
  surfMaxSpeed: 5.8,
  /** Zeal gained per second while actively Ice Surfing in Sunset Sprint. [0, 0.5] */
  surfZealPerSec: 0.16,
  /** Cooldown between Ice Surf callout events, in ms. [400, 4000] */
  surfCalloutCooldownMs: 1200,
};

export const SHRINES = {
  /** Faith restored immediately when Gary builds a new shrine. [0, 100] */
  refill: 25,
  /** Extra Faith per second from each shrine on this climb. [0, 5] */
  regenPerSec: 1.5,
  /** Most extra Faith per second all your shrines can add together, so long climbs stay tense. [0, 20] */
  maxRegenBonus: 7.5,
  /** Danger has to last at least this long to count as a near-death experience. [0, 2000] */
  minPerilMs: 250,
  /** A power used this soon before the danger started still counts as saving him. [0, 3000] */
  powerLeadMs: 700,
  /** The danger counts as over once he's been safe this long. [100, 5000] */
  calmMs: 1000,
  /** After a save, how long he has to reach solid ground and build the shrine. [1000, 30000] */
  buildWindowMs: 12000,
  /** Falling faster than this counts as danger. [3, 20] */
  fallSpeed: 9,
  /** Being this far through drowning (0 to 1) counts as danger. [0, 1] */
  drownLevel: 0.25,
  /** No new shrine within this distance of an existing one. [0, 2000] */
  spacing: 350,
};

export const RAGDOLL = {
  /** A body part hitting something faster than this makes a "thud" (dust, shake, maybe a small splat). [1, 20] */
  thudSpeed: 5.5,
  /** Minimum time between thuds, so one bounce doesn't spam splats. [0, 1000] */
  thudGapMs: 110,
  /** Lost beanies and boots kept on the mountain before the oldest disappears. [0, 50] */
  maxSouvenirs: 12,
  /** How hard the bear swats him away (sideways). [0, 15] */
  bearTossX: 5.5,
  /** How hard the bear swats him away (upwards). [0, 20] */
  bearTossY: 10,
  /** How fast he spins after a bear swat. [0, 1] */
  bearSpin: 0.22,
  /** How much of a fatal hit bounces back as a cartoon bounce. [0, 1.5] */
  bounce: 0.45,
  /** Biggest cartoon bounce. [0, 20] */
  maxBounce: 8,
  /** How fast he cartwheels when your gust kills him. [0, 1] */
  flungSpin: 0.3,
  /** How long he stays pancaked before boinging back up. [0, 4000] */
  pancakeMs: 1300,
  /** How hard he boings up after being pancaked. [0, 15] */
  pancakeBoing: 7,
  /** How long he stays stiff, arms up, after the lightning gets him. [0, 4000] */
  zappedMs: 900,
};

/** Collision categories (bit flags). Everything not listed is `default`. Not tunable. */
export const CAT = {
  default: 0x0001,
  gary: 0x0002,
  bridge: 0x0004,
  ragdoll: 0x0008,
  /** Lost beanies and boots: they land on the scenery but never trip Gary up. */
  debris: 0x0010,
  bear: 0x0020,
  boulder: 0x0040,
  goat: 0x0080,
  /** One-way jump-through elevated High-Road ledges (Gary passes upward freely and lands cleanly on top). */
  oneWay: 0x0100,
};

/** Bonus rewards and rules for creative cross-power and hazard-on-hazard synergies. */
export const SYNERGY = {
  /** Faith refunded when a Sky Boulder directly intercepts a rolling boulder. [0, 40] */
  bullseyeRefund: 16,
  /** Extra shockwave reach (px) when a Sky Boulder directly intercepts a rolling boulder. [0, 300] */
  bullseyeShockBonus: 110,
  /** How long an Earth pillar stays standing and crackling after taking a lightning bolt, in milliseconds. [1000, 10000] */
  electrifiedMs: 4500,
  /** How close a bear or goat must be to an electrified pillar for the charge to zap it, in pixels. [40, 260] */
  pillarZapRadius: 215,
  /** Faith refunded when an electrified pillar zaps a bear or goat. [0, 40] */
  lightningRodRefund: 14,
  /** Minimum wait before the same electrified pillar can zap Gary again, in milliseconds. [300, 3000] */
  pillarShockGaryCooldownMs: 1100,
  /** Gentle horizontal push away from an electrified pillar when Gary bumps it, in pixels per tick. [1, 8] */
  pillarShockBounceX: 3.6,
  /** Gentle upward hop when Gary bumps an electrified pillar, in pixels per tick. [1, 8] */
  pillarShockBounceY: 3.2,
  /** How close a bear or goat must be under a knocked beehive to get swarmed, in pixels. [80, 450] */
  hiveSabotageRadius: 370,
  /** How far a gusted bee swarm can redirect onto a nearby bear or goat, in pixels. [120, 700] */
  swarmRedirectRange: 380,
  /** Minimum alignment between the gust direction and a creature for a bee swarm redirect. [0, 0.9] */
  swarmRedirectMinDot: 0.35,
  /** How long sabotaging bees swirl around the victim before dispersing, in milliseconds. [500, 4000] */
  beeSabotageDurationMs: 1800,
  /** Faith refunded when a beehive mounts a Bee Sabotage on a nearby creature. [0, 40] */
  beeSabotageRefund: 15,
  /** Uphill horizontal launch speed when a rising Earth pillar ricochets a rolling boulder, in pixels per tick. [3, 18] */
  ricochetVx: 8.5,
  /** Upward launch speed when a rising Earth pillar ricochets a rolling boulder, in pixels per tick. [3, 18] */
  ricochetVy: 9.5,
  /** Faith refunded when a rising Earth pillar ricochets a rolling boulder. [0, 40] */
  ricochetRefund: 14,
  /** How far beyond each pond bank a Sky Boulder splash can chain to hazards, in pixels. [80, 500] */
  splashChainRange: 240,
  /** Faith refunded when a pond splash chain reaches at least one hazard. [0, 40] */
  pondSplashRefund: 14,
  /** Horizontal vault speed when a Nimbus Cloud Sky-Punts a rolling boulder or snowball. [2, 16] */
  skyPuntVx: 7.2,
  /** Upward vault speed when a Nimbus Cloud Sky-Punts a rolling boulder or snowball over Gary. [4, 20] */
  skyPuntVy: 11.5,
  /** Faith refunded when a Nimbus Cloud Sky-Punts a rolling boulder or snowball. [0, 40] */
  skyPuntRefund: 16,
  /** Uphill horizontal launch speed when a Sky Boulder bounces off a Nimbus Cloud (Super Boing). [2, 18] */
  superBoingVx: 8.6,
  /** Upward cannonball launch speed when a Sky Boulder bounces off a Nimbus Cloud (Super Boing). [5, 22] */
  superBoingVy: 13.2,
  /** Faith refunded when a Sky Boulder bounces off a Nimbus Cloud (Super Boing). [0, 40] */
  superBoingRefund: 18,
  /** How long a Nimbus Cloud stays electrified after absorbing a lightning bolt, in ms. [1000, 8000] */
  staticCushionMs: 3500,
  /** How close a bear or goat must be to an electrified Nimbus Cloud to get zapped, in px. [60, 280] */
  staticCushionZapRadius: 165,
  /** Faith refunded when an electrified Nimbus Cloud zaps a nearby bear or goat. [0, 40] */
  staticCushionRefund: 14,
  /** Uphill horizontal launch speed when a Hot-Spring Geyser blasts a plugged Sky Boulder (Cork Pop). [2, 18] */
  corkPopVx: 7.8,
  /** Upward launch speed when a Hot-Spring Geyser blasts a plugged Sky Boulder (Cork Pop). [6, 24] */
  corkPopVy: 14.5,
  /** Faith refunded when a Hot-Spring Geyser triggers a Cork Pop on a Sky Boulder. [0, 40] */
  corkPopRefund: 18,
  /** Faith refunded when a forward Gust slingshots Gary out of a Halo Tether swing. [0, 40] */
  slingshotRefund: 16,
  /** Faith refunded when chaining a Nimbus Cloud bounce with a Halo Tether latch (Trapeze). [0, 40] */
  trapezeRefund: 16,
  /** Faith refunded when a tethered boulder, snowball, or magma bomb smashes another hazard. [0, 40] */
  wreckingBallRefund: 18,
  /** Faith refunded when a Sky Boulder or Halo Tether intercepts an arcing Lava Bomb (Meteor Catch). [0, 40] */
  meteorCatchRefund: 18,
  /** Faith refunded when a Sky Boulder clogs an open Chomper Plant (Jawbreaker). [0, 40] */
  jawbreakerRefund: 16,
  /** Faith refunded when a Kinetic-Banked Chrono projectile smashes a hazard or blasts an incoming threat away (Time Bomb). [0, 40] */
  timeBombRefund: 14,
  /** Zeal awarded in Sunset Sprint for a Time Bomb synergy. [0, 0.6] */
  timeBombZeal: 0.30,
  /** Faith refunded when Gary walks or Nimbus-bounces across a Chrono-frozen projectile (Chrono Step). [0, 40] */
  chronoStepRefund: 10,
  /** Zeal awarded in Sunset Sprint for a Chrono Step synergy. [0, 0.6] */
  chronoStepZeal: 0.25,
  /** Faith refunded when Gary rides a Dust Devil uphill with Gust or high Zeal (Dust Surf). [0, 40] */
  dustSurfRefund: 12,
  /** Zeal awarded in Sunset Sprint for a Dust Surf synergy. [0, 0.6] */
  dustSurfZeal: 0.32,
  /** Faith refunded when an Earth pillar or Sky Boulder blocks a Solar Prism beam so Gary passes through the shadow (Eclipse). [0, 40] */
  eclipseRefund: 14,
  /** Zeal awarded in Sunset Sprint for an Eclipse beam-block synergy. [0, 0.6] */
  eclipseZeal: 0.28,
  /** Faith refunded when propping a Cosmic Rubber Stamp with Earth or bouncing it with Nimbus (Paper Jam). [0, 40] */
  paperJamRefund: 16,
  /** Zeal awarded in Sunset Sprint for a Paper Jam synergy. [0, 0.6] */
  paperJamZeal: 0.26,
  /** Faith refunded when routing Gary through an Express Soul-Tube or catching a Reject launch (Express Mail). [0, 40] */
  expressMailRefund: 16,
  /** Zeal awarded in Sunset Sprint for an Express Mail synergy. [0, 0.6] */
  expressMailZeal: 0.34,
  /** Faith refunded when vaulting off a Chrono-frozen or Nimbus-bounced Winged Hall Monitor halo (Halo Hop). [0, 40] */
  haloHopRefund: 14,
  /** Zeal awarded in Sunset Sprint for a Halo Hop synergy. [0, 0.6] */
  haloHopZeal: 0.28,
  /** Faith refunded when shielding a Nervous Sun Flare with Earth or superheating a Sky Boulder (Sunscreen). [0, 40] */
  sunscreenRefund: 16,
  /** Zeal awarded in Sunset Sprint for a Sunscreen synergy. [0, 0.6] */
  sunscreenZeal: 0.28,
  /** Zeal awarded in Sunset Sprint when you trigger any cross-power or hazard synergy. [0, 0.5] */
  synergyZealBonus: 0.16,
};

/** Authored slapstick set-pieces on Sunny Foothills (tutorial). */
export const SUNNY = {
  /** Base Camp starting x for the loose picnic hat Gust toy. [80, 320] */
  hatStartX: 195,
  /** Horizontal x of the springy wooden pond diving plank tip. [860, 920] */
  plankX: 896,
  /** Forward speed imparted when Gary springs off the pond diving plank. [1, 6] */
  plankBounceVx: 2.6,
  /** Upward pop when Gary springs off the pond diving plank. [1.5, 8] */
  plankBounceVy: 4.1,
  /** Horizontal center of the destructible Bear Picnic campsite. [1940, 2140] */
  picnicX: 2050,
  /** Horizontal x of the sacrificial Tier 1 quarry warning barricade. [3340, 3500] */
  barricadeX: 3420,
  /** Horizontal x of the teetering Tier 2 quarry boulder stack. [4160, 4280] */
  stackX: 4235,
  /** Radius around the Tier 2 quarry stack within which a Sky Boulder shatters it cleanly. [60, 180] */
  stackHitRadius: 120,
  /** Horizontal x of the sacrificial metal trail pole that draws the demo lightning bolt. [4420, 4500] */
  demoPoleX: 4465,
  /** Gary x that triggers the harmless demonstration lightning strike on the metal pole. [4260, 4400] */
  demoTriggerX: 4320,
  /** Height (px) of the sacrificial metal demo pole on Storm Knoll. [90, 180] */
  demoPoleHeight: 138,
  /** How long the grumpy summit cloud stays busted away after a pillar absorbs its bolt (ms). [4000, 18000] */
  cloudBustMs: 12000,
  /** Horizontal x of the celebratory mossy victory kicker right before the Practice Sun. [4860, 4950] */
  kickerX: 4915,
  /** Forward launch speed off the victory meadow kicker. [2, 8] */
  kickerVx: 4.4,
  /** Upward launch pop off the victory meadow kicker toward the Practice Sun. [3, 10] */
  kickerVy: 6.2,
};

/** Authored set-pieces, rides, and storm chase on Mt. Blunder (CASE #002). */
export const BLUNDER = {
  /** Minimum cruising speed (px/tick) on the runaway Honey Barrel. [2.5, 7] */
  barrelMinSpeed: 3.5,
  /** Maximum downhill speed (px/tick) on the runaway Honey Barrel. [5, 11] */
  barrelMaxSpeed: 7.2,
  /** Downhill acceleration (px/tick²) applied while rolling on the Honey Barrel. [0.02, 0.14] */
  barrelAccel: 0.036,
  /** Maximum impact speed (px/tick) at which Gary safely bumps the leaning pine instead of flattening. [2, 6] */
  barrelSafeImpact: 4.6,
  /** Upward launch pop when the Honey Barrel hits an Earth pillar ramp. [5, 12] */
  barrelRampVy: 8.4,
  /** Radius (px) around the leaning orchard pine within which a Sky Boulder shatters it. [55, 150] */
  pineSmashRadius: 96,
  /** Radius (px) around the Seesaw drop pad within which a Sky Boulder triggers a catapult launch. [55, 160] */
  seesawHitRadius: 115,
  /** Upward velocity (px/tick) imparted by a Sky Boulder seesaw catapult launch. [9, 18] */
  seesawLaunchVy: 13.5,
  /** Forward velocity (px/tick) imparted by a Sky Boulder seesaw catapult launch. [3, 10] */
  seesawLaunchVx: 6.4,
  /** Maximum catenary sag (px) at the center of the Rope Suspension Bridge. [12, 64] */
  bridgeSag: 32,
  /** How long (ms) sustained load on a suspension bridge plank takes to crack it to breaking. [900, 3500] */
  bridgeCrackMs: 1550,
  /** Crack rate multiplier applied while Gary walks normally over an intact plank. [0.1, 1.5] */
  bridgeWalkCrackRate: 0.42,
  /** Extra crack rate multiplier on visibly rotted bridge planks. [1.0, 3.5] */
  bridgeRottedRate: 1.95,
  /** Crack fraction [0..1] added to a bridge plank by a charging goat stomp. [0.25, 1] */
  bridgeGoatCrack: 0.72,
  /** Delay (ms) after the East bridge anchor snaps before the first plank fails. [60, 400] */
  bridgeAnchorSnapMs: 160,
  /** Stagger interval (ms) between consecutive planks failing during the bridge collapse cascade. [30, 140] */
  bridgeCascadeStepMs: 65,
  /** How early (ms) each plank's suspender ropes snap before the plank itself drops out. [40, 200] */
  bridgeSuspenderLeadMs: 95,
  /** Radius (px) around the Lumberyard log-pile chock within which a Sky Boulder releases the log stampede. [55, 150] */
  logChockRadius: 105,
  /** Speed (px/tick) of rolling cedar logs unleashed from the Lumberyard log pile. [4, 10] */
  logStampedeSpeed: 6.8,
  /** Cruising speed (px/tick) of Gary surfing the Cedar Log Flume. [3.5, 8.5] */
  flumeSpeed: 5.4,
  /** Downhill current carrying Gary when he lands without the log, in px/tick. [0, 5] */
  flumeCurrent: 2.6,
  /** Radius (px) around the Flume overhead cross-beam within which a Sky Boulder smashes it. [55, 150] */
  flumeBeamRadius: 100,
  /** Upward jump pop (px/tick) off the Flume splashdown mouth. [5, 11] */
  flumeLaunchVy: 7.4,
  /** Forward speed (px/tick) off the Flume splashdown mouth. [4, 9.5] */
  flumeLaunchVx: 6.2,
  /** How long (ms) the lightning-struck Fire Lookout Tower groans before tipping. [1800, 4000] */
  towerGroanMs: 2200,
  /** Duration (ms) of the Fire Lookout Tower falling arc across the gorge. [650, 1500] */
  towerFallMs: 850,
  /** Radius (px) around the Fire Lookout uphill brace within which a Sky Boulder flips it right. [60, 160] */
  towerBraceRadius: 115,
  /** Interval (ms) between Stalking Supercell lightning target locks on Thunderhead Ridge. [2400, 6500] */
  supercellPeriodMs: 4100,
  /** Telegraph duration (ms) of the Supercell ground reticle before the lethal bolt strikes. [1250, 2400] */
  supercellTelegraphMs: 1480,
  /** Horizontal lethal strike radius (px) of a Stalking Supercell bolt. [40, 100] */
  supercellStrikeRadius: 68,
  /** Radius (px) within which an Earth pillar catches and redirects the Supercell bolt. [110, 240] */
  supercellRodRadius: 175,
  /** How long (ms) catching a bolt on an Earth pillar stuns the Stalking Supercell. [1800, 5500] */
  supercellStunMs: 3400,
  /** Chain-lightning arc radius (px) from an electrified Earth pillar into nearby goats or trees. [140, 340] */
  supercellArcRadius: 250,
  /** Upward launch pop (px/tick) from the Summit Weather-Vane finale blast. [5, 12] */
  vaneLaunchVy: 8.6,
  /** Forward speed (px/tick) from the Summit Weather-Vane finale blast. [4, 10] */
  vaneLaunchVx: 6.4,
};

/** Mt. Sizzle (CASE #004) set-piece contraption tuning: Stacked Canopy, Caldera Spa, Linked Pressure Chimney & Crater Cork. */
export const SIZZLE = {
  /** Radius (px) within which a Sky Boulder or Gust knocks loose a hanging Canopy Coconut, Tiki Gong, or Obsidian Lantern. [50, 150] */
  dropTriggerRadius: 96,
  /** Upward velocity (px/tick) from the High Canopy Bamboo Spring-Bough launcher. [10, 18] */
  springBoughVy: 14.4,
  /** Forward velocity (px/tick) from the High Canopy Bamboo Spring-Bough launcher. [4, 11] */
  springBoughVx: 7.6,
  /** Width (px) of each buoyant Caldera Pumice Raft. [110, 220] */
  raftWidth: 146,
  /** How long (ms) Gary can stand on a Sinking Pumice Raft before it submerges into magma. [1000, 3500] */
  raftSinkMs: 1450,
  /** Maximum sink depth (px) when a Pumice Raft submerges beneath the magma surface. [36, 90] */
  raftMaxSink: 62,
  /** Upward catapult pop (px/tick) when a Sky Boulder snaps a Pumice Raft's anchor chain. [7, 15] */
  raftPopVy: 11.4,
  /** Radius (px) around the Tiki Counterweight Magma Ladle that triggers hoisting the submerged Stone Spa Bridge. [60, 160] */
  ladleHitRadius: 112,
  /** How long (ms) the hoisted Stone Spa Bridge stays dry above the caldera before slowly sinking back. [5000, 24000] */
  bridgeHoldMs: 11500,
  /** Depth (px) the Stone Spa Bridge rests below the caldera magma surface when submerged. [30, 90] */
  bridgeSubmergeDepth: 56,
  /** Rise speed (px/s) of the hoisted Stone Spa Bridge. [70, 320] */
  bridgeRaiseSpeed: 240,
  /** How long (ms) a Sky Boulder cork plugs a Pressure-Linked Source Blowhole. [5000, 18000] */
  boulderCorkMs: 8000,
  /** How long (ms) a toppled Leaning Tiki Totem plugs a Pressure-Linked Source Blowhole. [5000, 18000] */
  totemPlugMs: 8500,
  /** Radius (px) around a Source Blowhole within which a Sky Boulder wedges into a Boulder Cork. [45, 130] */
  corkDropRadius: 82,
  /** Idle plume height (px) of a Pressure-Linked uphill Super-Vent before its source is plugged. [140, 300] */
  baseVentHeight: 220,
  /** Supercharged safe turquoise plume height (px) of a Super-Vent when its Source Blowhole is plugged. [360, 680] */
  superPlumeHeight: 530,
  /** Vertical acceleration (px/tick²) inside an active Super-Vent plume. [0.4, 1.8] */
  superPlumeLift: 1.05,
  /** Maximum upward speed (px/tick) inside an active Super-Vent plume. [7, 15] */
  superPlumeMaxVy: 12.2,
  /** Minimum uphill forward push (px/tick) inside an active Super-Vent plume. [3, 9] */
  superPlumeForwardVx: 5.8,
  /** Pressure buildup duration (ms) once Gary boards the Grand Crater Cork before it tips if unpopped. [1500, 3500] */
  corkTiltFailMs: 1750,
  /** Upward launch velocity (px/tick) when the Grand Crater Cork blasts skyward. [11, 19] */
  corkLaunchVy: 15.6,
  /** Forward launch velocity (px/tick) when the Grand Crater Cork blasts Gary over the Crater Rim. [5, 12] */
  corkLaunchVx: 8.8,
};

/** Mt. Mirage (CASE #005) set-piece tuning: Mirage Oasis, Tipping Obelisk, Sun-Baffle, Colossal Hourglass, Reflecting Mirrors & Sun-Dial Alignment. */
export const MIRAGE = {
  /** Duration (ms) for the Tipping Lapis Obelisk to topple into a stone bridge over Quicksand #1. [300, 1400] */
  obeliskFallMs: 620,
  /** Radius (px) around the Tipping Obelisk within which a Gust, Sky Boulder, or Tether knocks it over. [60, 170] */
  obeliskTriggerRadius: 118,
  /** Distance (px) at which Gary's approach pops a shimmering heat-haze Mirage. [80, 360] */
  miragePopDist: 185,
  /** Duration (ms) the Swiveling Bronze Sun-Baffle holds its shaded horizontal Eclipse canopy. [4000, 20000] */
  baffleShadeMs: 10500,
  /** Radius (px) around the Swiveling Sun-Baffle within which a power flips it into shade. [60, 160] */
  baffleHitRadius: 112,
  /** Duration (ms) the Colossal Hourglass chute stays clamped shut after striking its Tilt-Lever. [4000, 22000] */
  hourglassClampMs: 11000,
  /** Duration (ms) a Gust bends the Colossal Hourglass sand cascade safely sideways. [1500, 10000] */
  hourglassGustBendMs: 4500,
  /** Downward slowing tug (px/tick) when Gary stands inside the unblocked Hourglass sand waterfall. [0.05, 0.8] */
  hourglassSandPush: 0.24,
  /** How long (ms) Gary can stand directly under the pouring Hourglass sandfall before being buried. [1200, 3500] */
  hourglassBuryMs: 1450,
  /** Radius (px) around the Hourglass Tilt-Lever within which a Sky Boulder or Gust clamps the chute. [55, 160] */
  hourglassLeverRadius: 108,
  /** Duration (ms) a Reflecting Temple Mirror stays aligned skyward into its Sun-Crystal / Sun-Lock. [4000, 24000] */
  mirrorLockMs: 12500,
  /** Radius (px) around a Reflecting Mirror within which a Gust, Sky Boulder, or Tether aligns it skyward. [60, 170] */
  mirrorHitRadius: 118,
  /** Vertical lift acceleration (px/tick²) of a Sun-Crystal-charged Golden Super-Updraft. [0.4, 2.0] */
  mirrorUpdraftLift: 1.04,
  /** Maximum upward speed (px/tick) inside a Sun-Crystal-charged Golden Super-Updraft. [6, 15] */
  mirrorUpdraftMaxVy: 11.4,
  /** Sizzle grace (ms) inside a live reflected Mirror sun-beam before scorching Gary. [240, 1400] */
  mirrorScorchGraceMs: 280,
  /** Bonus Faith refunded when triggering a major Mt. Mirage optical or clockwork mechanism. [0, 35] */
  actionFaithRefund: 9,
};

/** Mt. Audacity (CASE #006) finale tuning: Pearly Gates, Auditor Rival, Archive Spire, Gravity Office & Nervous Sun Boss Chase. */
export const AUDACITY = {
  /** Leftward push speed (px/tick) on the Act 1 Pearly Gates Intake moving queue walkway. [0.1, 1.8] */
  walkwaySpeed: 0.62,
  /** Full open-slam-reopen period (ms) of the Act 1 Pearly Gates crusher doors. [3000, 9000] */
  gatePeriodMs: 5200,
  /** Warning chime + shudder telegraph (ms) before the Pearly Gates slam shut (must stay >= 1200). [1200, 2800] */
  gateTelegraphMs: 1500,
  /** How long (ms) the Pearly Gates remain slammed shut before swinging open again. [500, 2400] */
  gateClosedMs: 1100,
  /** How long (ms) an Earth pillar or Tether latch holds the Pearly Gates jammed open. [1800, 6500] */
  gateJamMs: 3400,
  /** How long (ms) a strong Gust stalls the Pearly Gates before slamming. [300, 2000] */
  gateGustHoldMs: 1100,
  /** How long (ms) a Sky Boulder wedged in the Pearly Gates hinge jams them open. [3000, 12000] */
  gateBoulderJamMs: 6500,
  /** Interval (ms) between Auditor construct or violation inspections in Acts 1–3. [2000, 14000] */
  auditorInspectMs: 4200,
  /** Shadow + wind-up telegraph (ms) before the Auditor slams VOID or a Violation Stamp (>= 1450). [1450, 2600] */
  auditorTelegraphMs: 1480,
  /** Sliding window (ms) in which repeated spot-power casts count toward FORM 27B suspension. [8000, 35000] */
  auditorSpamWindowMs: 18000,
  /** Cast count of the same spot power within the spam window that triggers a FORM 27B suspension. [2, 8] */
  auditorSpamThreshold: 3,
  /** Duration (ms) a FORM 27B suspension blocks an overused spot power. [2000, 10000] */
  auditorSuspendMs: 5000,
  /** How long (ms) a Boulder bonk or Tether yank dazes the Auditor and pauses inspections. [3000, 14000] */
  auditorDazeMs: 8000,
  /** How long (ms) Gusting away the Auditor's paperwork delays its next inspection. [1500, 8000] */
  auditorPaperworkDelayMs: 4500,
  /** Restitution kick speed (px/tick) when Gary bounces off an Archive Spire stamp bumper. [4, 14] */
  spireBumperKick: 8.6,
  /** Slam extension distance (px) of a reactive Archive Spire filing drawer. [40, 140] */
  spireDrawerReach: 88,
  /** Radius (px) within which Earth, Boulder, or Gust depresses an Archive Spire pressure pedal. [45, 130] */
  spirePedalRadius: 82,
  /** Gravity-ON duration (ms) in the Act 3 Gravity Office cycle. [3000, 12000] */
  officeOnMs: 6000,
  /** Gravity-OFF duration (ms) in the Act 3 Gravity Office cycle. [2500, 10000] */
  officeOffMs: 5000,
  /** Warning klaxon duration (ms) before gravity flips OFF or ON in Act 3 (>= 1200). [1200, 2600] */
  officeWarnMs: 1500,
  /** Fraction of normal gravity felt while gravity is OFF in the Act 3 Gravity Office. [0.05, 0.35] */
  officeGravityScale: 0.12,
  /** Extra duration (ms) added or forced when Boulder smashes the Act 3 Gravity Breaker Box. [1500, 7000] */
  officeBreakerForceMs: 3200,
  /** Horizontal distance (px) at which Gary startles the Act 4 Nervous Sun into flinching. [350, 950] */
  sunFlinchDist: 700,
  /** Sweat-drop flinch telegraph (ms) before the Nervous Sun flees to its next perch (>= 1200). [1200, 2600] */
  sunFlinchMs: 1400,
  /** Travel speed (px/s) of the Nervous Sun darting between perches. [320, 1400] */
  sunFleeSpeed: 960,
  /** How long (ms) blowing away the Sun's Shyness Cloud pins it in embarrassment. [1500, 6000] */
  sunPinGustMs: 2800,
  /** How long (ms) Halo Tether or Chrono Bubble pins the Nervous Sun in place. [2000, 7000] */
  sunPinControlMs: 4200,
  /** How long (ms) bonking the Nervous Sun with a Sky Boulder dazes and pins it. [1800, 6000] */
  sunPinBoulderMs: 3400,
  /** Flicker warning duration (ms) before a retreating Sun light-bridge retracts. [900, 2400] */
  bridgeRetractTelegraphMs: 1350,
  /** Fall distance (px) below the cloud deck inside a Return-to-Sender Void before Gary is returned to Earth. [90, 280] */
  voidKillDepth: 195,
  /** Bonus Faith refunded when triggering a major Mt. Audacity mechanism or Sun pin. [0, 35] */
  actionFaithRefund: 10,
  /** Base duration (ms) of Mt. Audacity's Front Porch grand finale before the summary opens. [4000, 14000] */
  finaleClimaxMs: 9500,
  /** Extended celebration hold (ms) after Gary high-fives the Nervous Sun so Gold Stars, Case Closed & Moon rise play out. [2000, 12000] */
  finalePostBoopMs: 7200,
  /** Hard cap (ms) on Mt. Audacity's grand finale celebration even after chained boops. [6000, 18000] */
  finaleMaxClimaxMs: 13500,
};

/** Composable world-rule tuning for future shifts (e.g. the Night Shift gravity tide). */
export const WORLD_RULES = {
  gravityTide: {
    /** Gravity multiplier while the heavy tide is active. [1, 2.5] */
    heavyScale: 1.45,
    /** Gravity multiplier while the floaty tide is active. [0.1, 1] */
    floatyScale: 0.42,
    /** Cooldown in milliseconds before the gravity tide can be toggled again. [0, 5000] */
    cooldownMs: 900,
  },
};

/** Two-Player Local Co-Op (Committee of Gods) blame attribution window and teamwork bonuses. */
export const COOP = {
  /** How long (ms) a player power contact stays on Gary's blame record for friendly-fire attribution. [800, 6000] */
  blameWindowMs: 2500,
  /** Extra Faith refunded when one co-op player triggers a physics synergy off the other's construct. [0, 30] */
  jointSynergyBonus: 8,
  /** Shared Custody Faith regeneration multiplier so two cursors coordinate spending instead of spamming. [0.6, 1.25] */
  sharedRegenScale: 0.9,
};

/** 1v1 Local PvP (The Auditor's Shift): Guardian vs. Saboteur budget, guardrails, and ability tuning. */
export const AUDITOR_SHIFT = {
  /** Maximum Audit Budget bar capacity in The Auditor's Shift. [40, 200] */
  budgetMax: 100,
  /** Starting Audit Budget at the beginning of each round. [0, 100] */
  budgetStart: 60,
  /** Passive Audit Budget regeneration per second. [2, 40] */
  budgetRegenPerSec: 12,
  /** Audit Budget regen multiplier during quiet stretches when Gary is not in peril or lured. [1.0, 2.0] */
  budgetQuietRegenMult: 1.35,
  /** Post-respawn spawn protection lockout (ms) during which all Auditor abilities are blocked. [1000, 6000] */
  spawnGraceMs: 3000,
  /** Maximum Gary deaths in a single round before the mercy cap ends the round immediately. [3, 20] */
  mercyDeathCap: 10,
  /** Audit Budget cost to cast an Auditor Crosswind gust. [5, 80] */
  crosswindCost: 25,
  /** Maximum Crosswind strength as a fraction of Guardian Gust max strength. [0.25, 0.85] */
  crosswindMaxFraction: 0.55,
  /** Minimum pause (ms) between consecutive Auditor Crosswind casts. [150, 2000] */
  crosswindCooldownMs: 650,
  /** Vertical velocity multiplier applied to Gary by Auditor Crosswind (keeps horizontal shove punchy without easy slams). [0.1, 1.0] */
  crosswindVerticalScale: 0.45,
  /** Audit Budget cost to plant a FREE HUGS Lure Sign. [10, 80] */
  lureCost: 35,
  /** How long (ms) a FREE HUGS Lure Sign stays standing before expiring. [1500, 12000] */
  lureDurationMs: 5000,
  /** Distance (px) at which Gary spots and sprints toward a FREE HUGS Lure Sign. [120, 450] */
  lureRadius: 260,
  /** Distance (px) within which a Guardian Sky Boulder smashes a FREE HUGS Lure Sign early. [40, 180] */
  lureSmashRadius: 85,
  /** Minimum Guardian Gust strength that shatters a FREE HUGS Lure Sign immediately. [3.0, 14.0] */
  lureGustSmashStrength: 6.5,
  /** Audit Budget cost to slam a Form 27B Stamp on the Guardian's last used power. [15, 90] */
  form27BCost: 45,
  /** How long (ms) Form 27B jams the Guardian's most recently cast power. [1500, 8000] */
  form27BDurationMs: 4000,
  /** Cooldown (ms) before the Auditor can slam Form 27B again. [3000, 20000] */
  form27BCooldownMs: 10000,
};

/** 1v1 Local PvP (Keep Your Friend Alive): Guardian vs. Playable Sabotage Gary tuning. */
export const FRIEND_MODE = {
  /** Natural uphill forward walk factor when Playable Gary holds no steering input. [0.2, 1.1] */
  walkBias: 0.72,
  /** Forward uphill speed multiplier when Playable Gary sprints right toward hazards. [1.0, 2.2] */
  sprintFactor: 1.45,
  /** Backward braking/walk speed factor (capped below forward walk so Gary cannot jog back to spawn). [0.15, 0.9] */
  reverseFactor: 0.48,
  /** Upward hop velocity (px/tick) when Playable Gary jumps over pillars or into hazards. [5, 15] */
  jumpVel: 8.8,
  /** Cooldown (ms) between consecutive Playable Gary jumps. [200, 1500] */
  jumpCooldownMs: 550,
  /** Grounded coyote-time forgiveness window (ms) for Playable Gary jumps. [40, 350] */
  coyoteMs: 140,
  /** Grounded coyote-time forgiveness window (ms) for Playable Gary Ragdoll Dives. [40, 350] */
  diveCoyoteMs: 110,
  /** Horizontal launch velocity (px/tick) for Playable Gary's Ragdoll Dive / Hug Lunge. [3, 14] */
  diveVx: 7.6,
  /** Upward launch velocity (px/tick) for Playable Gary's Ragdoll Dive / Hug Lunge. [1, 10] */
  diveVy: 4.8,
  /** Duration (ms) of the Ragdoll Dive flop and reduced ground traction. [250, 1400] */
  diveDurationMs: 650,
  /** Cooldown (ms) between consecutive Playable Gary Ragdoll Dives. [600, 4000] */
  diveCooldownMs: 1600,
  /** Stall duration (ms) without advancing before the anti-stall Sun Pull urge triggers. [1500, 8000] */
  sunPullDelayMs: 4000,
  /** Forward distance (px) Gary must advance past his watermark to reset the Sun Pull stall timer. [15, 160] */
  sunPullAdvancePx: 45,
  /** Duration (ms) the Sun Pull urge overrides leftward braking and drags Gary uphill. [800, 5000] */
  sunPullDurationMs: 2000,
  /** Uphill speed multiplier applied while the Sun Pull urge is actively pulling Gary forward. [1.0, 2.4] */
  sunPullSpeedFactor: 1.55,
  /** Stall timer multiplier when Playable Gary actively holds reverse/brake without advancing. [1.0, 3.0] */
  sunPullReverseRate: 1.5,
  /** Faith refunded when the Guardian intercepts a diving or threatened Playable Gary. [0, 30] */
  interceptRefund: 10,
  /** Minimum cooldown (ms) between Guardian intercept refunds in Friend Mode. [500, 6000] */
  interceptCooldownMs: 2800,
  /** Maximum Gary deaths in a single round before the mercy cap ends the round immediately. [3, 20] */
  mercyDeathCap: 10,
};

/** 2-Player Same-Screen Race (Double Booking): Gold-Beanie Gary vs. Blue-Beanie Gary tuning. */
export const DOUBLE_BOOKING = {
  /** Horizontal spacing between Gold-Beanie Gary and Blue-Beanie Gary at the starting line, in px. [0, 80] */
  spawnOffsetPx: 18,
  /** Maximum horizontal distance between the two Garys before the trailing Gary warps forward, in px. [400, 1600] */
  maxSeparationPx: 900,
  /** Brief grace timer past maximum separation before the trailing Gary warps forward, in ms. [0, 2000] */
  warpGraceMs: 350,
  /** Brief hazard immunity (ms) granted to a Gary right after a rubber-band warp so landing never insta-kills. [500, 3000] */
  warpSafeMs: 1500,
  /** Fallback distance behind the leader when warping without an ahead checkpoint, in px. [80, 600] */
  warpFallbackBehindPx: 220,
  /** How long (ms) a rival god's power contact stays on a Gary's blame record for sabotage kills. [800, 6000] */
  sabotageWindowMs: 3000,
  /** Maximum extra camera pullback units to keep both racing Garys framed together. [2, 16] */
  maxCamPullback: 9.5,
};

/** Everything the tuning panel shows, by group name. */
export const TUNING = { SUNNY, BLUNDER, WIPEOUT, SIZZLE, MIRAGE, AUDACITY, GARY, ICE, WIND, POND, BEAR, GOAT, TREE, BEEHIVE, CHASM, BOULDERS, SNOWBALL, AVALANCHE, CORNICE, GEYSER, CHOMPER, LAVA, BLOWHOLE, BRIDGE, MOVING_PLATFORM, ROTATING_SLAB, SUN_PENDULUM, SOLAR_PRISM, DUST_DEVIL, QUICKSAND, RUBBER_STAMP, SOUL_TUBE, HALL_MONITOR, STARLIGHT_DOME, SUN_FLARE, UPDRAFT, MUSHROOM, POWDER, SCREE, STORM, ENERGY, POWERS, SHRINES, RAGDOLL, CHALLENGE, FEATHER, SPRINT, SKILL, SYNERGY, WORLD_RULES, REVIEW, COOP, AUDITOR_SHIFT, FRIEND_MODE, DOUBLE_BOOKING };
