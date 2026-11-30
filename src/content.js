// The lots: in this city, information is the merchandise.
// Each lot is a secret cargo — two properties shown, one hidden.
// Placeholder content for the skeleton; Venice-generated flavor lands in the art pass.

export const LOT_POOL = [
  { name: 'The Glassmaker’s Formula', icon: 'glass', props: ['prestige', 'murano'], hidden: 'provenance', flavor: 'Aphorisms in lampwork, worth a guild’s ransom.' },
  { name: 'A Cipher Key of the Ten', icon: 'cipher', props: ['state', 'cipher'], hidden: 'recency', flavor: 'One key in the rotation. Which rotation is the question.' },
  { name: 'The Informer’s Name', icon: 'informer', props: ['dangerous', 'state'], hidden: 'accuracy', flavor: 'Someone in this room is in this envelope.' },
  { name: 'Letters of a Cardinal', icon: 'cardinal', props: ['prestige', 'scandal'], hidden: 'completeness', flavor: 'Seventeen letters. Perhaps. The wax is unbroken.' },
  { name: 'The Salt Tax Ledgers', icon: 'salt', props: ['merchant', 'cipher'], hidden: 'tampering', flavor: 'Two columns of numbers. One of them is true.' },
  { name: 'A Map of the Lagoon Channels', icon: 'lagoon', props: ['merchant', 'naval'], hidden: 'depth-soundings', flavor: 'The channels shift. Maps do not.' },
  { name: 'The Composer’s Unfinished Mass', icon: 'mass', props: ['prestige', 'art'], hidden: 'completion', flavor: 'Music no living ear has heard.' },
  { name: 'A Widow’s Testimony', icon: 'widow', props: ['dangerous', 'scandal'], hidden: 'veracity', flavor: 'She saw everything. She says.' },
  { name: 'The Spice Manifest', icon: 'spice', props: ['merchant', 'naval'], hidden: 'authenticity', flavor: 'What the Serenissima actually imports, in ink.' },
  { name: 'A Plague Doctor’s Journal', icon: 'plague', props: ['art', 'dangerous'], hidden: 'date', flavor: 'The last winter, written daily.' },
];

export const HIDDEN_PROP_REVEAL = {
  'provenance': 'its provenance is genuine',
  'recency': 'the key is current',
  'accuracy': 'the name is accurate',
  'completeness': 'the set is complete',
  'tampering': 'the ledgers are untampered',
  'depth-soundings': 'the soundings are recent',
  'completion': 'the mass is nearly complete',
  'veracity': 'her testimony holds',
  'authenticity': 'the manifest is authentic',
  'date': 'the journal is of the fatal year',
};

export const ROUND_COUNT = 7;

export const FLAVOR = {
  inquisitorOpens: [
    'The Inquisitor breaks the wax.',
    'Gloved hands. The seal parts.',
    'No ceremony. The envelope opens.',
  ],
  verifyOk: 'seal holds',
  verifyCracked: 'SEAL BROKEN — contents substituted',
  tideWarnings: ['the water is at the first step', 'the water is at the second step', 'the lion’s mouth closes soon'],
};

// The voices of the masks. The moretta cannot speak — but the room murmurs,
// and a mask says plenty with a tilt of the head. Reaction lines per opponent,
// keyed to the moment. Grudge tiers: 0 civil, 1 cold, 2+ venomous.
export const VOICE = {
  count: {
    accusedFalse: ['"Bid what things are worth," the Count says. "Check the wax."', '"A false word is a bid too," he says. "Overpriced."'],
    caughtOther: ['"Wax never lies," the Count murmurs. "People do."'],
    wins: ['The Count inclines his head — collecting what was fairly his.'],
    loses: ['"Second price is an honest mirror," he allows.'],
  },
  braggart: {
    accusedFalse: ['Her fan snaps shut. "I win in the open, darling."', '"Me?" A laugh, a beat too loud. "Watch me."'],
    caughtOther: ['"Amateur," she whispers — then checks her own seal.'],
    wins: ['She looks around as if the room owed her this.'],
    loses: ['"I would have paid triple," she fumes.'],
  },
  gobbo: {
    accusedFalse: ['"Me? I merely admire envelopes," Il Gobbo smiles.', 'A slow shrug. "Accusations are cheap. Seals are not."'],
    caughtOther: ['Il Gobbo studies the ceiling. Very interesting plaster.'],
    wins: ['He pockets the lot — already nearer the door.'],
    loses: ['"Fair price," he says, filing the fact away.'],
  },
  player: {
    caught: ['The room exhales. Somewhere, someone is delighted.'],
    escapeTamper: ['No one turned. The lion keeps your secret.'],
  },
};

// One-line diegetic quips — the masks speak in asides, not paragraphs.
export const VOICE_SHORT = {
  count: {
    accusedFalse: ['The Count inclines the white mask. "Check the wax."'],
    caughtOther: ['"The wax never lies," the Count murmurs.'],
    wins: ['The Count collects what was fairly his.'],
    loses: ['"Second price is an honest mirror," he says.'],
  },
  braggart: {
    accusedFalse: ['Her fan snaps shut. "How dare you."'],
    caughtOther: ['"Amateur," she whispers — then checks her own seal.'],
    wins: ['She looks around as if it were owed to her.'],
    loses: ['"I would have paid triple," she fumes.'],
  },
  gobbo: {
    accusedFalse: ['Il Gobbo smiles. "I merely admire envelopes."'],
    caughtOther: ['Il Gobbo studies the ceiling. Very interesting plaster.'],
    wins: ['He pockets the lot — already nearer the door.'],
    loses: ['"Fair price," he says softly, filing it away.'],
  },
  player: {
    caught: ['The room exhales. Somewhere, someone is delighted.'],
    escapeTamper: ['No one turned. The lion keeps your secret.'],
  },
};
