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
    snowball: ['GIANT SNOWMAN!!', 'BUILD A SNOWMAN!!', 'FROSTY FRIEND!!', 'SNOW HUG!!'],
    snowballPatch: ['SNOWBALL SURF!!', 'LOOK MA NO HANDS!!', 'BIG ROLLY SNOW!!', 'SNOW UNICYCLE!!'],
    avalanche: ['WHOA BIG SNOW!!', 'WHITE WAVE!!', 'RACE THE SNOW!!', 'BIG FLUFFY WAVE!!'],
    fallingTree: ['FREE BRIDGE!!', 'TIMBER BRIDGE!!', 'ooh log walk!!', 'NICE TREE!!'],
    geyser: ['HAND WARMER!!', 'ooh cozy steam!!', 'STEAM FACIAL!!', 'TOASTY VENT!!'],
    storm: ['ooh... sparkly!', 'SPARKLES!!', 'SKY GLITTER!!', 'pretty lights!!'],
    chomper: ['FREE SAMPLE!!', 'ooh free berry!!', 'SNACK TIME!!', 'YUM BERRY!!'],
    lava: ['SPICY SOUP!!', 'ooh forbidden soup!!', 'ORANGE CHILI!!', 'SOUP TIME!!'],
    lavaBomb: ['POP FLY!!', 'OUTFIELD CATCH!!', 'i got it!!', 'FLY BALL!!'],
    crumbleBridge: ['NEAT BRIDGE!!', 'SHAKY ROCKS!!', 'ooh... wobbly!'],
    sunPendulum: ['GIANT SWING!!', 'PLAYGROUND!!', 'BIG GOLD SWING!!', 'PUSH ME!!'],
    solarPrism: ['ooh free tan!!', 'BEACH BEAM!!', 'WARM SUNSPOT!!', 'TANNING TIME!!'],
    dustDevil: ['CARNIVAL RIDE!!', 'FREE TORNADO!!', 'SPIN ME!!', 'WHOOSH RIDE!!'],
    quicksand: ['BURIED TREASURE!!', 'ooh golden handle!!', 'FINDERS KEEPERS!!', 'STUCK LOOT!!'],
    rubberStamp: ['ooh red rug!!', 'BIG BUTTON!!', 'FREE STAMP!!', 'SHINY RED DOT!!'],
    soulTube: ['ooh big straw!!', 'MAIL RIDE!!', 'SHINY TUBE!!', 'WHEEE VACUUM!!'],
    hallMonitor: ['FRIEND WITH WINGS!!', 'NICE HALO!!', 'HIGH FIVE!!', 'ooh tiny wings!!'],
    starlightDome: ['ooh floaty!!', 'I AM CLOUD!!', 'STAR BUBBLE!!', 'SPACE HOP!!'],
    sunFlare: ['ooh warm spot!!', 'SUN WAVING!!', 'GOLD SPOTLIGHT!!', 'TOASTY BEAM!!'],
    lureSign: ['FREE HUGS!!', 'friend sign!!', 'ooh free hugs!!', 'HUG SIGN!!'],
  } as Partial<Record<HazardKind, Pool>>,

  /** Over and over while he goes for it. */
  chase: {
    pond: ['fishies!', 'here fishy fishy', 'swimmin time!', 'i can breathe water probably'],
    bear: ['HUG!!', "c'mere bear!!", 'hug hug hug', 'bear!! wait!!'],
    goat: ['here goaty goaty', 'pet pet pet', 'good goat!!', 'nice horns!!'],
    beehive: ['honey honey honey', 'yum yum!!', 'gimme honey!!', 'poke poke!!'],
    chasm: ['mine mine mine', 'shiny!!', "i'm coming coin!!"],
    boulder: ['ball!!', 'i got it i got it', 'mine!!', 'catch!!'],
    snowball: ['pat pat snowman!!', 'frosty friend!!', 'needs a carrot!!', 'big chilly hug!!'],
    snowballPatch: ['WHOA FASTER!!', 'i am balancing!!', 'TOO BIG TOO BIG!!', 'wobble wobble!!'],
    avalanche: ['gotta go fast!!', 'SO MUCH SNOW!!', 'outrun the fluff!!'],
    fallingTree: ['bridge time!!', 'walking on wood!!', 'coming through!!'],
    geyser: ['warm hands!!', 'toasty fingers!!', 'ooh steamy!!', 'nice sauna!!'],
    storm: ['sparkly sparkly', 'i wanna touch it', 'up up up!!', 'come here sparkles'],
    chomper: ['free sample!!', 'berry berry berry', 'nibbles!!', 'nice salad!!'],
    lava: ['just one toe!!', 'test the soup!!', 'ooh spicy!!', 'tastes warm!!'],
    lavaBomb: ['i got it!! i got it!!', 'pop fly!!', 'back back back!!', 'glove ready!!'],
    crumbleBridge: ['tip toe!!', 'wobbly bridge!!', 'neat rocks!!'],
    sunPendulum: ['swing time!!', 'lemme grab on!!', 'my turn!!'],
    solarPrism: ['so relaxing!!', 'getting bronze!!', 'crisping nicely'],
    dustDevil: ['spinny ride!!', 'wheee carnival!!', 'arms out!!', 'swirl me!!'],
    quicksand: ['ALMOST GOT IT!!', 'pull pull pull!!', 'my treasure!!', 'heavy spoon!!'],
    rubberStamp: ['standing on red!!', 'boop the button!!', 'what does it say??', 'neat big stamp!!'],
    soulTube: ['whoa windy!!', 'big gold straw!!', 'sucky tube!!', 'hang on beanie!!'],
    hallMonitor: ['high five friend!!', 'nice visor!!', 'pet the wings!!', 'i have a pass!!'],
    starlightDome: ['wheee floating!!', 'look no floor!!', 'space gary!!', 'so bouncy!!'],
    sunFlare: ['ooh warm glow!!', 'hi up there sun!!', 'standing in gold!!', 'cozy beam!!'],
    lureSign: ['hug hug hug!!', 'free hugs!!', 'nice sign!!', 'i want a hug!!'],
  } as Partial<Record<HazardKind, Pool>>,

  /** Diving into the pond. */
  dive: ['*gulp*', '*glub*', 'brb fish', 'deep breath! *gulp*'],
  /** Keep Your Friend Alive: Playable Gary Ragdoll Dive / Hug Lunge shouts. */
  friendDive: ['WHEEE!!', 'HUG TIME!!', 'CANNONBALL!!', 'NO HANDS!!'],
  /** Keep Your Friend Alive: Anti-stall Sun Pull urge shouts. */
  sunPull: ['OOOH SUN!!', 'SUN CALLING!!', 'UPHILL TIME!!', 'SHINY SKY!!'],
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
    snowballPatch: ['nice dismount!!', 'wheee snow launch!!', 'ta-da!!'],
    avalanche: ['phew. too cold', 'beat the snow!!', 'bye big snow!!'],
    fallingTree: ['neat log!!', 'free ramp!!', 'timber!!'],
    geyser: ['aww. cold now', 'no more bubbles :(', 'where steam go'],
    pond: ['where did the fish go?', 'fishies went upstairs!', 'rock ate my fish.'],
    chasm: ['huh?', 'aww.'],
    storm: ['aww. no sparkles', 'where did sparkles go', 'come back cloud!!'],
    chomper: ['aww. plant full', 'bye snack :(', 'plant ate rock!!'],
    lava: ['aww. too hot', 'bye soup'],
    lavaBomb: ['aww. hot ball gone', 'where spicy ball go'],
    crumbleBridge: ['huh? bridge gone'],
    sunPendulum: ['clock stopped!!', 'neat gold bridge!!'],
    solarPrism: ['ooh nice shade!!', 'sun took a break'],
    dustDevil: ['aww. sand stopped', 'where swirl go'],
    quicksand: ['ooh solid floor!!', 'sand got crunchy'],
    rubberStamp: ['ooh paper jam!!', 'stamp got stuck!!', 'boing stamp!!'],
    soulTube: ['EXPRESS MAIL!!', 'wheee fast tube!!', 'tube stopped :('],
    hallMonitor: ['dizzy halo!!', 'bye wing friend', 'nice velvet rope'],
    starlightDome: ['gravity is back!!', 'that was floaty!!'],
    sunFlare: ['ooh nice shade!!', 'sun calmed down', 'cool umbrella!!'],
    lureSign: ['aww no hugs', 'where sign go', 'bye hug sign :('],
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
  /** Muffled shouting while rolled inside a Growing Snowball. */
  snowballTrapped: ['mffph!! cold!!', 'too much snow!!', 'rolling!! rolling!!', 'i am a snowball!!'],
  /** Balancing wildly atop an erupting Hot-Spring Geyser plume. */
  crackingSnow: ['crunchy floor!!', 'i think it likes me', 'the snow is clapping!!'],
  trial: {
    snow: ['i am a snowball now', 'look no legs!!'],
    steam: ['the mountain sneezed', 'warm elevator!!'],
    nimbus: ['again again AGAIN', 'i meant to do that'],
    jump: ['i can see my lodge!!', 'where did my legs go'],
  },
  geyserRide: ['WHOA FOUNTAIN!!', 'tall water!!', 'so high!!', 'wobbly jet!!'],
  /** Snagged by a Chomper Plant vine tongue in a tug-of-war. */
  chomperTug: ['HEY MY PACK!!', 'bad salad!! let go!!', 'not a snack!!', 'hey!! my beanie!!'],
  /** Testing the lava rim with one tentative boot. */
  lavaToeDip: ['just one toe!!', 'ooh warm rim!!', 'test the soup!!'],
  /** Clinging joyfully to a swinging Sun-Dial Pendulum. */
  pendulumCling: ['HIGHER!! HIGHER!!', 'BEST SWING EVER!!', 'wheee!! push me!!'],
  /** Popped free from Quicksand onto a Chrono crust with treasure! */
  quicksandPop: ['GOT IT!! ZOOM!!', 'crunchy floor!!', 'treasure time!!'],
  /** Stepping onto a sizzling landed Lava Bomb puddle. */
  hotFoot: ['HOT HOT HOT!!', 'OW!! MY BOOTS!!', 'SPICY FLOOR!!', 'TOASTY TOES!!'],
  /** Snapped out of a Solar Prism sunbathing trance by an Eclipse shadow. */
  solarShade: ['aww shade :(', 'my tan!!', 'who turned off sun'],
  /** Comedic barks when a shimmering desert Mirage pops right in front of Gary. */
  miragePop: ['hey my pool!!', 'where beach go??', 'fake sand!!', 'ooh sparkly air!!'],
  /** Excited barks when Gary spots the Fake Sun mirage and leaps eagerly toward it. */
  fakeSunBait: ['TINY SUN!!', 'MINI SUN!! HUG!!', 'OOH LOW SUN!!'],
  /** Comedic barks when Gary wanders under the Colossal Hourglass sand cascade. */
  hourglassSand: ['ooh giant sandbox!!', 'sandy beanie!!', 'big clock shower!!'],
  /** Comedic barks when a Temple Reflecting Mirror aligns into a glowing Sun-Crystal. */
  mirrorLock: ['ooh shiny mirror!!', 'LASER SHOW!!', 'cool light trick!!'],
  /** Mt. Audacity barks: queue cutting, Pearly Gates, Archive Spire, Gravity Office, Nervous Sun, Requisition. */
  queueFriends: ['hi new friends!!', 'nice waiting line!!', 'excuse me!! coming thru!!'],
  pearlyGates: ['PEARLY!! SHINY!!', 'BIG FANCY DOOR!!', 'KNOCK KNOCK!!'],
  pearlyGatesKnock: ['HELLO?? OPEN UP!!', 'KNOCK KNOCK!!', 'ANYBODY HOME??'],
  tubeWhee: ['WHEEE TUBE!!', 'UP UP UP!!', 'FAST ELEVATOR!!'],
  flyingDesk: ['a FLYING desk!!', 'FLOATY STAPLER!!', 'WHOA NO FLOOR!!'],
  freeWater: ['FREE WATER!!', 'ooh office snacks!!', 'NICE COOLER!!'],
  sunHug: ['SUN!! HUG!!', 'COME HERE SUN!!', 'HIGH FIVE TIME!!'],
  sunRunsAway: ['why is it running', 'WAIT UP SUN!!', 'HEY COME BACK!!'],
  requisition: ['new magic!!', 'ooh shiny tools!!', 'FANCY DESK!!'],
  auditorUhOh: ['uh oh boss angel!!', 'IS THAT A CLIPBOARD??', 'NO PAPERWORK!!'],
  /** Passing cleanly overhead past a hazard during a fast glide or flight. */
  passBy: ['hi down there!!', 'bye!! busy!!', 'wheee excuuuuse me!!', 'later!!'],
  /** Non-obsessive incoming alert when a previously deflected projectile truly returns. */
  incoming: ['WHOA COMING BACK!!', 'uh oh again!!', 'duck!!'],
  /** Clean tangential bailout off a Growing Snowball ride. */
  snowballBailout: ['TA-DA!!', 'SICK DISMOUNT!!', 'WHEEE SNOW LAUNCH!!'],
  /** Skimming the leading edge of an avalanche for a powder boost. */
  avalancheSkim: ['SURFING THE WAVE!!', 'FAST SNOW!!', 'WHOOSH!!'],
  /** Launched cleanly uphill by a redirected goat or tipping tree seesaw. */
  uphillBoost: ['WHEEE SHORTCUT!!', 'BOOST!!', 'EXPRESS LANE!!'],

  /** One of your powers moved him and he's fine: he's delighted. */
  luck: {
    gust: ['wind likes me', 'good wind today'], earth: ['nice floor', 'lucky me'],
    boulder: ['helpful rock', 'lucky me'], nimbus: ['lucky cloud'], tether: ['nice string'], chrono: ['slow day'],
  } as Record<PowerKind, Pool>,
  pattern: {
    gust: ['that wind again', 'i remember that breeze'], earth: ['how did that happen', 'weird'],
    boulder: ['that rock again', 'weird'], nimbus: ['how did that happen', 'hi again cloud'],
    tether: ['that string again'], chrono: ['weird'],
  } as Record<PowerKind, Pool>,
  /** Mt. Sizzle awareness (stage 3): quiet suspicion someone might actually be helping. */
  suspect: {
    gust: ['was that you', 'hello again', 'helpful wind', 'someone there'],
    earth: ['was that you', 'someone there', 'helpful floor'],
    boulder: ['was that you', 'someone there', 'thanks rock?'],
    nimbus: ['hello again', 'was that you', 'someone there'],
    tether: ['someone there', 'was that you', 'hello again'],
    chrono: ['was that you', 'someone there'],
  } as Record<PowerKind, Pool>,
  companion: ['ready?', 'nearly there', 'stay close'],
  friends: ["we're back!!", 'hi again', 'missed u', 'ready?'],
  /** Postgame mountain-specific callbacks when revisiting climbs after completing the campaign. */
  postgameByLevel: {
    tutorial: ["we're back!!", 'remember this place?', 'still there?', 'same hill!!'],
    'mt-blunder': ['same rock!!', 'bear friend!!', 'missed u', 'hi again'],
    'mt-wipeout': ['still snowy!!', 'remember this place?', 'still there?', 'hi again'],
    'mt-sizzle': ['still spicy!!', 'nice spa!!', 'still there?', 'missed u'],
    'mt-mirage': ['remember the stairs?', 'shiny sand!!', 'still there?', 'hi again'],
    'mt-audacity': ['nice office!!', 'hi again', 'missed u', "we're back!!"],
  } as Record<string, Pool>,
  /** Mt. Mirage awareness (stage 4): quiet trust in an unseen companion (no explicit finale thank-you yet). */
  trust: {
    gust: ["knew you'd catch me", 'hi again', 'good wind', "we're nearly there"],
    earth: ["knew you'd catch me", 'hi again', 'good floor'],
    boulder: ['good timing', 'hi again', "we're nearly there"],
    nimbus: ["knew you'd catch me", 'hi again', 'good catch'],
    tether: ["knew you'd catch me", 'hi again', 'good save'],
    chrono: ['good timing', 'hi again', "we're nearly there"],
  } as Record<PowerKind, Pool>,
  firstDay: {
    gust: ['wow windy', 'lucky me', 'the air likes me'],
    earth: ['helpful floor', 'thanks dirt'],
    boulder: ['thanks rock', 'good rock'],
    nimbus: ['thanks cloud'], tether: ['nice string'], chrono: ['slow day'],
  } as Record<PowerKind, Pool>,
  thanks: {
    gust: ['wow thanks wind', 'wheee!', 'who pushed me', 'the air likes me', 'whoosh!'],
    earth: ['the ground likes me!!', "i'm tall now", 'ooh. elevator', 'up we go!'],
    boulder: ['rock from the sky!!', "it's raining rocks", 'cool rock', 'did the sky drop that'],
    nimbus: ['boing!!', 'squishy cloud!!', 'i bounced!!', 'fluffy sky!!', 'wheee boing!!'],
    tether: ['wheee swing!!', 'shiny vine!!', 'i am a monkey!!', 'zip zip!!', 'halo swing!!'],
    chrono: ['ooh time bubble!!', 'EVERYTHING STOPPED!!', 'shiny clock dome!!', 'zoom zoom!!'],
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
    quicksunk: ['phooey. sandy. hi!', 'sand was deep. hi!', 'got sand in my beanie'],
    scorched: ['crispy. hi!', 'beam was bright. hi!', 'got a 3-second tan'],
    gonged: ['my ears are ringing. hi!', 'BONG!! hi!', 'did a big bell hit me'],
    stamped: ['i got denied. hi!', 'am i paperwork now', 'red ink tastes funny'],
    flared: ['sun is shy. hi!', 'extra crispy. hi!', 'warm beam!! hi!'],
    returned: ['long fall. hi!', 'saw my house!! hi!', 'back already!! hi!'],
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
  summitArrival: ['there you are', 'i have a plan', 'i practiced for this'],
  summitContact: {
    highFive: ['it tastes yellow', 'my hand is sunny', 'HOT HOT HOT!!', 'worth it'],
    gust: ['my nose got there first', 'THAT WAS FAST!!', 'my face is warm'],
    earth: ['the floor helped', 'i am very tall now', 'thank you floor'],
    nimbus: ['sorry i was napping', 'my foot did it', 'comfy sky'],
    tether: ['i did a circle', 'which way is up', 'i meant to do that'],
  },
  summitNearMiss: ['i need taller shoes', 'my arms are too short', 'can you come lower'],
  summitDunk: ['i put it back', 'DOUBLE BOOP!!', 'it bounced', 'one more please'],
  summitSuper: ['my hat did it', 'GOOD JOB HAT!!', 'i am a professional', 'THREE WHOLE SUNS!!'],
  summitRock: ['GOOD JOB ROCK!!', 'he got there first', 'very talented rock'],
  /** Series-finale Mt. Audacity Gold Star shower cheer after high-fiving the Nervous Sun. */
  finaleStars: ['SO MANY GOLD STARS!!', 'gold stars!! for me!!'],
  /** Series-finale Mt. Audacity summit punchline as the Crescent Moon rises. */
  finaleMoon: ['ooh shiny moon!!'],
  /** Series-finale Mt. Audacity parting line as Gary excitedly eyes the Moon. */
  finaleNext: ['NEXT MOUNTAIN??', 'next mountain?! yay!!'],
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
  chrono: ['the magic pause button', 'Lord Clock-Dome', 'Big Shiny Hourglass', 'the time snowglobe'],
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
  fallingTree: [
    'Stood directly under a falling pine tree.',
    'Heard "TIMBER!" and walked closer to look.',
    'Mistook a falling tree for a free bridge.',
    'Flattened by autumn forestry.',
  ],
  snowballed: ['Rolled into a snowman.', 'Packed into a giant snowball.', 'Became the core of a runaway snowball.'],
  snowballCaught: ['Tried to hug a giant snowball.', 'Embraced a snowball. The snowball grew.', 'Wanted a snowman. Became one.'],
  snowballPatch: [
    'Rode a runaway snowball straight into disaster.',
    'Forgot to bail off the giant rolling snowball.',
    'Turned a loose-snow unicycle into a full-body cast.',
  ],
  avalanche: [
    'Lost a footrace to an entire mountainside of snow.',
    'Buried under an avalanche while trying to surf it.',
    'Became the filling in a glacier-sized snow sandwich.',
  ],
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
  blowhole: [
    'Stood directly over an erupting volcanic vent.',
    'Looked down a rumbling blowhole to see what was inside.',
    'Launched into a scalding geothermal chimney.',
  ],
  quicksunk: [
    'Mistook a quicksand pit for a luxury spa.',
    'Sank steadily while insisting it felt cozy.',
    'Became a permanent desert landmark.',
  ],
  sunPendulum: [
    'Timed a 3,000-year-old pendulum with his face.',
    'Tried to high-five a solid gold sun-disc.',
    'Became the second hand on an ancient clock.',
  ],
  solarPrism: [
    'Stood directly in an ancient solar laser for a quick tan.',
    'Tried to sunbathe in a focused temple death-ray.',
    'Discovered the sun-mirror works very well.',
  ],
  dustDevil: [
    'Walked briskly into a swirling sand tornado.',
    'Took an unscheduled sightseeing flight via dust devil.',
  ],
  stamped: [
    'Formally rejected by a three-ton Heaven HR rubber stamp.',
    'Stamped DENIED straight into the marble floor.',
    'Mistook a glowing red rejection zone for a welcome mat.',
  ],
  flared: [
    'Startled the sun into firing a defensive solar flare.',
    'Stood proudly in a warning beam from a very nervous star.',
    'Discovered the sun prefers a little personal space.',
  ],
  returned: [
    'Gary fell back to Earth. It took four minutes.',
    'Returned to sender via Express Sky Drop.',
    'Stepped off the cloud floor and saw all five mountains on the way down.',
  ],
  gateSlam: [
    'APPLICATION DENIED — pinched flat by the Pearly Gates.',
    'Cut the queue and got pinched flat by the Pearly Gates.',
    'Tried to slip through a closing heavenly crusher.',
    'Denied entry at the front door with extreme prejudice.',
  ],
  furnitureDrop: [
    'Gravity resumed while a flying office desk was directly overhead.',
    'Flattened by an unscheduled water-cooler delivery.',
    'Learned that zero-G is a revocable workplace privilege.',
  ],
  auditorStamp: [
    'Stood directly beneath an active Heaven HR VOID audit.',
    'Formally audited out of existence.',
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
    chrono: [
      'Unfroze a projectile straight into Gary. (That was you.)',
      'Learned that banked kinetic energy has consequences. (That was you.)',
    ],
    /** A rock from the sky landing right on him. */
    /** Lifted up on your pillar under the storm cloud. */
    zapped: ['Lifted up to meet the lightning. (That was you.)', 'Made the tallest thing on the mountain. (That was you.)'],
    smite: [
      'Smitten by a rock from the heavens. (That was you.)',
      'Struck by divine geology. (That was you.)',
      'Hit by a rock from the sky. (That was you.)',
    ],
    returned: [
      'Shoved straight through a hole in the clouds. (That was you.)',
      'Returned to Earth ahead of schedule. (That was you.)',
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
