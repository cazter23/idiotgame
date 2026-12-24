// Everything Gary says, the names he gives his shrines, and how the game describes his deaths.
// Pure data: the sim picks a line from a list at random (from its own random stream, so what he
// says never changes what happens). Add lines freely. A test checks the house style:
//
// - Gary's lines are lowercase, earnest and dumb ("ooh... fishies!"). SHOUTING in capitals is fine when
//   he's excited, but no Capitalised Words. Keep them short (they go in a speech bubble): 30 characters.
// - Death causes are dry, deadpan sentences ("Tried to hug a bear."). The ones where your power killed
//   him end with "(That was you.)", and only those.
// - Shrine names are what Gary thinks saved him. They're his names, so anything goes.

import type { HazardKind } from './hazards';
import type { PowerKind } from './powers';
import type { DeathKind } from './gary';

type Pool = readonly string[];

export const LINES = {
  /** "!  ..." when he spots it: the warning. Short and loud. */
  lure: {
    pond: ['ooh... fishies!', 'FISHIES!!', 'ooh... swimmy!', 'FISH FRIENDS!!'],
    bear: ['BEAR!! HUG!!', 'BIG DOG!!', 'FLUFFY!!', 'HUG TIME!!'],
    goat: ['GOAT!! PET!!', 'FLUFFY GOAT!!', 'HORN DOG!!', 'PET THE GOAT!!'],
    beehive: ['HONEY!!', 'ooh... honey!!', 'STICKY SNACK!!', 'FREE HONEY!!'],
    chasm: ['SHINY!!', 'A COIN!! MINE!!', 'ooh... sparkly!', 'MONEY!!'],
    boulder: ['BALL!!', 'BIG BALL!!', 'ROCK BALL!!', 'CATCH!!'],
    snowball: ['GIANT SNOWMAN!!', 'SNOW HUG!!', 'BIG SNOWBALL!!', 'FROSTY BALL!!'],
    geyser: ['WARM BUBBLES!!', 'HOT TUB!!', 'STEAMY!!', 'TOASTY HOLE!!'],
    storm: ['ooh... sparkly!', 'SPARKLES!!', 'SKY GLITTER!!', 'pretty lights!!'],
    chomper: ['ooh free snack!!', 'SHINY BERRY!!', 'SNACK TIME!!', 'YUM BERRY!!'],
    lava: ['WARM SOUP!!', 'ooh spicy soup!!', 'HOT TUB!!', 'ORANGE POOL!!'],
    lavaBomb: ['HOT BALL!!', 'SPICY ROCK!!', 'GLOWING BALL!!', 'CATCH!!'],
    crumbleBridge: ['NEAT BRIDGE!!', 'SHAKY ROCKS!!', 'ooh... wobbly!'],
  } as Partial<Record<HazardKind, Pool>>,

  /** Over and over while he goes for it. */
  chase: {
    pond: ['fishies!', 'here fishy fishy', 'swimmin time!', 'i can breathe water probably'],
    bear: ['HUG!!', "c'mere bear!!", 'hug hug hug', 'bear!! wait!!'],
    goat: ['here goaty goaty', 'pet pet pet', 'good goat!!', 'nice horns!!'],
    beehive: ['honey honey honey', 'yum yum!!', 'gimme honey!!', 'poke poke!!'],
    chasm: ['mine mine mine', 'shiny!!', "i'm coming coin!!"],
    boulder: ['ball!!', 'i got it i got it', 'mine!!', 'catch!!'],
    snowball: ['hug the snowman!!', 'frosty friend!!', 'roll with me!!', 'big chilly hug!!'],
    geyser: ['warm hands!!', 'ooh bubbles!!', 'cozy steam!!', 'jacuzzi time!!'],
    storm: ['sparkly sparkly', 'i wanna touch it', 'up up up!!', 'come here sparkles'],
    chomper: ['berry berry berry', 'free snack!!', 'yum yum!!', 'nice plant!!'],
    lava: ['spicy soup!!', 'dip a toe!!', 'so warm!!', 'hot tub time!!'],
    lavaBomb: ['hot ball!!', 'i got it!!', 'catch catch!!', 'spicy ball!!'],
    crumbleBridge: ['tip toe!!', 'wobbly bridge!!', 'neat rocks!!'],
  } as Partial<Record<HazardKind, Pool>>,

  /** Diving into the pond. */
  dive: ['*gulp*', '*glub*', 'brb fish', 'deep breath! *gulp*'],
  /** Jumping into the chasm after the coin. */
  jump: ['wheee!', 'geronimooo', 'coin here i come', 'YOLO'],
  /** Blind uphill panic sprint while chased by an angry bee swarm. */
  beePanic: ['BEES!! BEES!!', 'AHHHH!! BEES!!', 'NOT THE BEES!!', 'SPICY FLIES!!'],

  /** The thing he wanted went away (spooked, smashed, stopped). */
  gone: {
    bear: ['bye bear :(', 'come back bear!!', "he didn't want a hug", 'aww.'],
    goat: ['sleepy goat :(', 'bye goat', 'aww. dizzy goat'],
    beehive: ['aww. no honey', 'bye bees!!', 'phew. spicy flies'],
    boulder: ['aww.', 'my ball!!', 'ball broke :(', 'where ball go'],
    snowball: ['aww. melted :(', 'bye snowman', 'no snow hug?'],
    geyser: ['aww. cold now', 'no more bubbles :(', 'where steam go'],
    pond: ['where did the fish go?', 'fishies went upstairs!', 'rock ate my fish.'],
    chasm: ['huh?', 'aww.'],
    storm: ['aww. no sparkles', 'where did sparkles go', 'come back cloud!!'],
    chomper: ['aww. plant full', 'bye snack :(', 'plant ate rock!!'],
    lava: ['aww. too hot', 'bye soup'],
    lavaBomb: ['aww. hot ball gone', 'where spicy ball go'],
    crumbleBridge: ['huh? bridge gone'],
  } as Partial<Record<HazardKind, Pool>>,
  goneAny: ['huh?', 'aww.'],
  /** The lightning hit something next to him instead: the bang knocks the sparkles out of his head. */
  startled: ['WHOA!! LOUD!!', 'my hair is fizzy', "i'm all tingly", 'BOOM!! ok bye'],
  /** It got too far away. */
  far: ['huh? where did it go', 'it left??', 'hello??'],
  /** Stuck and fed up. */
  bored: ['meh. boring.', 'this is taking forever', "i'm bored now", 'whatever. hills!'],
  /** A big gust knocked the obsession clean out of his head. */
  scrambled: ['whoa!', 'WHOOSH', "i'm flying!!", 'which way is up'],
  /** A playful bonk from a small, not-yet-lethal snowball. */
  snowballBonk: ['aww chilly', 'brrr!!', 'hey!! cold!!', 'snow boop!!'],
  /** A geyser blasted a plugged sky boulder into orbit. */
  corkPop: ['WHOA!!', 'rock flew!!', 'bye rock!!'],

  /** One of your powers moved him and he's fine: he's delighted. */
  thanks: {
    gust: ['wow thanks wind', 'wheee!', 'who pushed me', 'the air likes me', 'whoosh!'],
    earth: ['the ground likes me!!', "i'm tall now", 'ooh. elevator', 'up we go!'],
    boulder: ['rock from the sky!!', "it's raining rocks", 'cool rock', 'did the sky drop that'],
    nimbus: ['boing!!', 'squishy cloud!!', 'i bounced!!', 'fluffy sky!!', 'wheee boing!!'],
    tether: ['wheee swing!!', 'shiny vine!!', 'i am a monkey!!', 'zip zip!!', 'halo swing!!'],
  } as Record<PowerKind, Pool>,

  /** Back from the dead, by how he died last. */
  respawn: {
    drowned: ['ow. hi!', "i'm all dry now. hi!", 'fish were mean', 'hi! (fish?)'],
    mauled: ['ow. hi!', 'bear hugs hurt', 'hi! bear?', 'my arm is fine probably'],
    spiked: ['ow. pointy. hi!', 'hi! coin?', 'my butt hurts'],
    flattened: ['ow. hi!', 'i feel flat. hi!', 'ball was heavy'],
    snowballed: ['brrr. hi!', 'i was a snowman!!', 'snow was heavy. hi!'],
    smitten: ['ow. hi!', 'the sky hit me', 'who threw that'],
    splat: ['ow. hi!', 'the ground was hard', 'hi! ground?'],
    flung: ['ow. hi!', "i flew!! then i didn't", 'wind was rough'],
    zapped: ['ow. hi!', 'my hair is fizzy. hi!', 'i can taste colours', 'hi! (bzzt)'],
    stung: ['ow. bumpy. hi!', 'bees are mean', 'hi! (no honey?)', 'ow. itchy. hi!'],
    toasted: ['ow. toasty. hi!', 'soup was too hot', 'hi! my boots smell burnt'],
    chomped: ['ow. soggy. hi!', 'plant was hungry', 'hi! (still want berry)'],
  } as Record<DeathKind, Pool>,
  /** Back from the dead for about the fifth time. */
  respawnAgain: ["i've been here before", 'hi again!', 'deja vu!', 'again!! ok!'],
  /** The very first time (dev start partway up the mountain). */
  hello: ['hi!', 'hello mountain!'],

  /** Saved from certain death. */
  miracle: ['A MIRACLE!!', "IT'S A SIGN!!", "I'M BLESSED!!", 'THANK U!!'],
  /** Saved again, near a shrine he's already built. */
  miracleAgain: ['thank u shrine!!', 'saved again!!', 'i love that shrine', 'thanks again!!', 'still alive!!'],
  /** Touching the sun. */
  win: [
    'hi sun!!! :D',
    'SUN!! i did it!!',
    'warm!! so warm!!',
    'UP!! FLING ME AT THE SUN!!',
    'HIGH FIVE THE SUN!!',
  ],
  /** Booped the giant sun: a normal, glorious High-Five. */
  sunBoop: ['I BOOPED THE SUN!!!', 'HIGH FIVE!! HOT HOT HOT!!', 'WORTH IT!!! :D', 'TOASTY HIGH FIVE!!'],
  /** Second consecutive Sun Boop juggle. */
  sunBoop2: ['AGAIN!! AGAIN!!', 'DOUBLE BOOP!!', 'SO BOUNCY!!', 'ONE MORE!!'],
  /** Third consecutive Sun Boop juggle: Super Nova Boop. */
  sunSuperBoop: ['SUPER NOVA BOOP!!!', '3X SUN CHAMPION!!', 'TOO COOL FOR GRAVITY!!', 'ULTIMATE HIGH FIVE!!!'],
  /** Booped the sun with a combo power touch: Cosmic Dunk. */
  sunCosmicDunk: ['COSMIC DUNK!!', 'I TOUCHED SPACE!!', 'BEST. LAUNCH. EVER!!'],
  /** A flung rock bonked the sun while Gary was still climbing the summit. */
  sunBonk: ['WHOA!! YOU BONKED THE SUN!!', 'HEY!! MY SUN!!', 'CAREFUL WITH THE SUN!!'],
  /** Power-specific summit finale gags. */
  sunMoonBounce: ['MOON BOUNCE!!', 'SPACE GARY!!', 'WHEEE ZERO G!!'],
  sunLasso: ['SUN LASSO!!', 'ORBITAL SWING!!', 'LOOP DE LOOP!!'],
  sunPodium: ['CHAMPION ELEVATOR!!', 'FIRST PLACE!!', 'TALLEST GARY!!'],
  /** Sunset Sprint hype barks at high Zeal. */
  zeal: ['zooming!!', 'wait for me sun', 'gotta go!!', 'fast feet!!', "sun won't wait"],
  /** A clean Feather Landing catch in a gust. */
  feather: ['soft landing!!', 'floating!!', 'nice catch wind', 'WHEW!!'],
  /** Clutch Save in the last split second. */
  clutch: ['SO CLOSE!!', 'WHOA!! NEAT!!', 'I AM FAST!!', 'whew!!'],
  /** Ice Surfing on a shallow forward gust across ice. */
  surf: ['WEEE!!', 'SO SMOOTH!!', 'NO BRAKES!!', 'ICE BOARDING!!'],

  /** Walking along with nothing going on. */
  idle: [
    'i love walking',
    'up up up',
    'the sun is my friend',
    'is that a cloud or a sheep',
    'i am very brave',
    'nice hill',
    'i bet the sun is soft',
    'hello rocks',
    'left foot right foot',
    'what does the sun eat',
    'la la la',
    'are we there yet',
    'this is easy',
  ],
  /** Walking along, a bit battered. */
  idleHurt: ['my leg feels funny', 'why do i have a bandage', "i'm basically fine", 'ow. still ow.', 'i feel like i died a bit'],
  /** Walking along, high up. */
  idleHigh: ['my ears popped', 'the air tastes thin', 'so close to the sun!!', 'clouds!! below me!!'],
};

/** Who Gary builds a shrine to, by which power saved him. */
export const SHRINE_NAMES: Record<PowerKind, Pool> = {
  gust: ['the wind', 'a big invisible push', 'Mr. Whoosh', 'the helpful breeze', 'the air (thank u)'],
  earth: ['a rock that stood up', 'the friendly floor', 'Big Standing Rock', 'the ground (good boy)'],
  boulder: ['a rock that fell from the sky', "the sky's spare rock", 'Lord Pebble of the Heavens', 'the ceiling'],
  nimbus: ['the squishy sky', 'the big marshmallow', 'boing god', 'the fluffy trampoline'],
  tether: ['the shiny sky vine', 'Saint Swingy', 'the golden yoink', 'Captain Halo Rope'],
};

/** How each death is described on the death card. */
export const CAUSES = {
  drowned: ['Went looking for fish. Found none.', 'Tried to breathe like a fish.', 'Joined the fish. Briefly.', 'Swam down. Forgot about up.'],
  mauled: [
    'Tried to hug a bear.',
    'Hugged a bear. The bear hugged harder.',
    'Offered a bear a hug. It declined.',
    'Bear hug, wrong way round.',
  ],
  /** Jumped in after the coin. */
  coin: ['Jumped in after a shiny thing.', 'Dove for a coin. Found spikes.', 'Went for the coin. Got the point.'],
  /** Fell in without meaning to. */
  spikes: ['Fell onto the spikes.', 'Found the bottom of the chasm.'],
  /** Ran at a boulder to catch it. */
  caught: ['Tried to catch a boulder.', 'Caught the boulder. The boulder won.', 'Went for the ball. The ball went for him.'],
  flattened: ['Flattened by a boulder.', 'Rolled over by a rock.', 'Stood in the way of a boulder.'],
  snowballed: ['Rolled into a snowman.', 'Packed into a giant snowball.', 'Became the core of an avalanche.'],
  snowballCaught: ['Tried to hug a giant snowball.', 'Embraced a snowball. The snowball grew.', 'Wanted a snowman. Became one.'],
  fell: ['Fell. Hard.', 'Met the ground at speed.', 'Discovered gravity.'],
  zapped: [
    'Reached for the lightning. It reached back.',
    'Struck by lightning. He was asking for it.',
    'Became the tallest thing on the mountain.',
  ],
  stung: [
    'Poked a beehive. Found bees.',
    'Wanted honey. Got bees instead.',
    'Tried to outrun an entire hive.',
    'Allergic to poor decisions.',
  ],
  chomped: [
    'Tried to steal a snack from a giant flytrap.',
    'Offered a hungry plant a closer look.',
    'Reached for the berry. Became the berry.',
  ],
  lavaPit: [
    'Dipped a toe into molten lava.',
    'Tested the spicy soup with both boots.',
    'Found the world’s hottest hot tub.',
  ],
  lavaBomb: [
    'Tried to catch a fresh lava rock.',
    'Hugged a falling lump of magma.',
    'Caught a volcanic meatball with his face.',
  ],
  /** Your powers. */
  yours: {
    gust: [
      'Blown into the scenery by divine wind. (That was you.)',
      'Gusted into the ground. (That was you.)',
      'Taught to fly, but not to land. (That was you.)',
    ],
    earth: ['Launched by a miracle pillar. (That was you.)', 'Sent flying by the ground. (That was you.)'],
    boulder: ['Smitten. (That was you.)', 'Bonked by a holy rock. (That was you.)'],
    nimbus: [
      'Trusted a cloud with his spine. (That was you.)',
      'Boinged straight into the afterlife. (That was you.)',
      'Took a miraculous shortcut into a cliff. (That was you.)',
    ],
    tether: [
      'Swung Gary straight into the cliff. (That was you.)',
      'Tarzan-swung directly into solid basalt. (That was you.)',
      'Learned the hard way that halos have no brakes. (That was you.)',
    ],
    /** A rock from the sky landing right on him. */
    /** Lifted up on your pillar under the storm cloud. */
    zapped: ['Lifted up to meet the lightning. (That was you.)', 'Made the tallest thing on the mountain. (That was you.)'],
    smite: [
      'Smitten by a rock from the heavens. (That was you.)',
      'Struck by divine geology. (That was you.)',
      'Hit by a rock from the sky. (That was you.)',
    ],
  },
};

/** Under "Gary made it!" on the summary at the summit. Same deadpan voice as the death causes. */
export const SUMMIT: Pool = [
  'He is reaching for the sun. The sun is not reaching back.',
  'He made it. He has no idea how.',
  'He thinks he did it all by himself.',
];

/** A random line from a pool, avoiding `avoid` (the last one said from it) when there's a choice. */
export function pickLine(pool: Pool, random: () => number, avoid?: string): string {
  const options = pool.length > 1 && avoid !== undefined ? pool.filter((l) => l !== avoid) : pool;
  return options[Math.floor(random() * options.length)] ?? pool[0] ?? '';
}
