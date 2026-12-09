// Plain-language tarot readings, one per card and orientation. The tarot API
// returns A. E. Waite's terse keyword lists ("Physician, Magus, mental
// disease, disgrace, disquiet."), which name a reversal without explaining
// it. These readings say what a card may be inviting, upright and reversed,
// and the view keeps Waite's text behind a disclosure for anyone who wants it.

export type TarotReading = {
  // One sentence that answers "what does this card mean here?"
  lead: string;
  // A second, quieter passage that explains the orientation.
  body: string;
};

type Oriented<T> = { upright: T; reversed: T };

const MAJORS: Record<string, Oriented<TarotReading>> = {
  fool: {
    upright: {
      lead: 'A fresh start, taken with trust before the whole path is visible.',
      body: 'The Fool invites a first step made with curiosity and a light pack. You may be readier to begin than you feel.',
    },
    reversed: {
      lead: 'A leap held back by doubt, or one taken without looking.',
      body: 'Reversed, the Fool\'s openness tips toward hesitation or carelessness. It may be worth asking what you are afraid to begin, and what you are rushing past.',
    },
  },
  magician: {
    upright: {
      lead: 'You already hold what you need; this is a moment to use it with intention.',
      body: 'The Magician gathers skill, focus, and will into one clear act. Name what you want to make, then put your hands to it.',
    },
    reversed: {
      lead: 'Skill and will are present, yet scattered, doubted, or pointed at the wrong thing.',
      body: 'Reversed, the Magician\'s power turns inward or goes astray: talent left unused, energy spent on appearances, or words that outrun actions. Notice where you are persuading when you could be creating, and bring one honest intention back into focus.',
    },
  },
  highpriestess: {
    upright: {
      lead: 'Quiet knowing sits beneath the surface; listen before you act.',
      body: 'The High Priestess keeps what is felt before it can be explained. Stillness, dreams, and patience may tell you more than extra information would.',
    },
    reversed: {
      lead: 'Your inner voice is speaking, and something is drowning it out.',
      body: 'Reversed, the High Priestess points to intuition ignored, secrets kept from yourself, or too much noise from outside. A little silence may let you hear what you already know.',
    },
  },
  empress: {
    upright: {
      lead: 'Abundance, care, and creative growth are close at hand.',
      body: 'The Empress tends what is alive: the body, the home, the work that wants to bloom. Let yourself receive as fully as you give.',
    },
    reversed: {
      lead: 'Care is flowing outward faster than it is being restored.',
      body: 'Reversed, the Empress shows nurture running dry: creative blocks, a neglected body, or giving that has become smothering. Turn some of that tending back toward yourself.',
    },
  },
  emperor: {
    upright: {
      lead: 'Steady structure and clear boundaries will hold what you are building.',
      body: 'The Emperor brings order, responsibility, and a firm hand. Decide what the rules are and stand behind them.',
    },
    reversed: {
      lead: 'Control has grown too tight, or the structure you need is missing.',
      body: 'Reversed, the Emperor\'s authority hardens into rigidity or collapses into disorder. Ask where you are gripping, and where a clear boundary would bring relief.',
    },
  },
  hierophant: {
    upright: {
      lead: 'Tradition, teachers, and shared practice have something to offer you now.',
      body: 'The Hierophant stands for learning inside a lineage. A trusted method or mentor may carry you further than going alone.',
    },
    reversed: {
      lead: 'An inherited rule no longer fits, and your own way is asking to be found.',
      body: 'Reversed, the Hierophant questions convention: beliefs followed out of habit, or pressure to conform. Keep what still rings true and set down what no longer does.',
    },
  },
  lovers: {
    upright: {
      lead: 'A choice of the heart, made in line with your values.',
      body: 'The Lovers speak of union, honesty, and choosing with your whole self. What you commit to now shapes who you become.',
    },
    reversed: {
      lead: 'Something is out of step between what you value and what you are choosing.',
      body: 'Reversed, the Lovers show disharmony: a relationship strained, a decision avoided, or a split between head and heart. Naming the mismatch honestly is the first repair.',
    },
  },
  chariot: {
    upright: {
      lead: 'Focused will carries you forward; hold the reins and keep your direction.',
      body: 'The Chariot wins by discipline, pulling opposing forces into one line. Set your aim and keep moving.',
    },
    reversed: {
      lead: 'Momentum has scattered, or you are pushing hard with no clear heading.',
      body: 'Reversed, the Chariot loses its steering: drive without direction, or force where patience would serve. Pause long enough to choose where you are going.',
    },
  },
  strength: {
    upright: {
      lead: 'Gentle courage and patience will do what force cannot.',
      body: 'Strength is the calm hand on the lion: compassion toward what is wild in you and in others. Quiet persistence is your power here.',
    },
    reversed: {
      lead: 'Confidence has dipped, and self-doubt or raw impulse is taking the lead.',
      body: 'Reversed, Strength turns into harshness toward yourself or a temper that slips its leash. Treat your fear the way you would treat a frightened animal: slowly and kindly.',
    },
  },
  hermit: {
    upright: {
      lead: 'Time alone, taken on purpose, will light the next step.',
      body: 'The Hermit withdraws to hear a quieter truth and carries a lamp for one stretch of path at a time. Solitude now is a form of guidance.',
    },
    reversed: {
      lead: 'Solitude has tipped into isolation, or you are avoiding the quiet you need.',
      body: 'Reversed, the Hermit shows withdrawal that no longer nourishes, or a refusal to look inward at all. Consider whether to step back toward people, or to finally sit down with yourself.',
    },
  },
  wheeloffortune: {
    upright: {
      lead: 'The wheel is turning; change is arriving and it favors those who move with it.',
      body: 'The Wheel of Fortune marks cycles, timing, and luck. What rises will fall and rise again, so meet this turn with openness.',
    },
    reversed: {
      lead: 'A turn of events feels against you, or you are bracing against a change already underway.',
      body: 'Reversed, the Wheel shows resistance to a cycle, a run of setbacks, or a pattern repeating. Look for the part you can influence and loosen your grip on what you cannot.',
    },
  },
  justice: {
    upright: {
      lead: 'Truth, fairness, and consequence are in play; act with integrity.',
      body: 'Justice weighs things as they are. A clear-eyed, honest decision now will stand up over time.',
    },
    reversed: {
      lead: 'Something is out of balance: a truth avoided, or a judgment that is unfair.',
      body: 'Reversed, Justice points to dodged accountability, bias, or harsh self-judgment. Look for where the scales tip, and what an honest reckoning would ask of you.',
    },
  },
  hangedman: {
    upright: {
      lead: 'Pause and let go; a new view comes from holding still.',
      body: 'The Hanged Man surrenders the usual angle and sees the world differently. Waiting is the work for now.',
    },
    reversed: {
      lead: 'A pause has become a stall, or you are resisting a surrender that would free you.',
      body: 'Reversed, the Hanged Man shows delay without insight: hanging on, putting off, sacrificing for little return. Ask what you are waiting for, and whether it is time to come down.',
    },
  },
  death: {
    upright: {
      lead: 'An ending makes room; something has finished so something else can begin.',
      body: 'Death speaks of transformation and almost never of a literal death. Let the old chapter close cleanly and trust the clearing.',
    },
    reversed: {
      lead: 'A needed ending is being resisted, and the old form lingers past its time.',
      body: 'Reversed, Death shows change held at the door: clinging, stagnation, fear of the next chapter. Notice what you keep alive out of habit and what would grow if you let it go.',
    },
  },
  temperance: {
    upright: {
      lead: 'Balance, patience, and the right blend bring healing.',
      body: 'Temperance mixes opposites slowly until they agree. Moderation and steady pacing serve you well now.',
    },
    reversed: {
      lead: 'Something is overdone or out of proportion, and balance wants restoring.',
      body: 'Reversed, Temperance shows excess, impatience, or parts of life pulling against each other. Small corrections, made calmly, will do more than a dramatic swing.',
    },
  },
  devil: {
    upright: {
      lead: 'An attachment has a hold on you; seeing it clearly loosens the chain.',
      body: 'The Devil names craving, compulsion, and the stories that keep you bound. The chains in this card are loose enough to lift off.',
    },
    reversed: {
      lead: 'A grip is loosening, and you are beginning to step free of what bound you.',
      body: 'Reversed, the Devil most often shows release: breaking a habit, facing a shadow, reclaiming power. It can also show a hold being hidden, so be honest about what still pulls at you.',
    },
  },
  tower: {
    upright: {
      lead: 'A sudden shake brings down what was built on unsteady ground.',
      body: 'The Tower clears false structures quickly. What falls now makes room for something truer.',
    },
    reversed: {
      lead: 'A shake-up is being delayed or softened, or it is happening quietly within.',
      body: 'Reversed, the Tower shows upheaval avoided, a crisis narrowly passed, or a private unraveling of old beliefs. What you are propping up may ask less of you once you let it change.',
    },
  },
  star: {
    upright: {
      lead: 'Hope returns, and with it calm and a sense of renewal.',
      body: 'The Star follows the storm with clear water and open sky. Rest, heal, and trust that you are being restored.',
    },
    reversed: {
      lead: 'Hope feels dim, and faith in yourself or the future has worn thin.',
      body: 'Reversed, the Star shows discouragement and distance from what inspires you. The light is still there; one small act of care can help you find it again.',
    },
  },
  moon: {
    upright: {
      lead: 'Things are less clear than they seem; move gently through uncertainty.',
      body: 'The Moon lights the path only partly and stirs dreams, fears, and intuition. Feel your way forward and wait for morning before you judge.',
    },
    reversed: {
      lead: 'Confusion is beginning to lift, or a fear is being pushed out of sight.',
      body: 'Reversed, the Moon shows illusions clearing and hidden things surfacing. It can also show anxiety pressed down, so let what you feel come into the light.',
    },
  },
  sun: {
    upright: {
      lead: 'Warmth, vitality, and simple joy; things are going well.',
      body: 'The Sun shines without conditions. Let yourself be seen, enjoy what is good, and share it.',
    },
    reversed: {
      lead: 'The joy is still here, though clouded or harder to feel right now.',
      body: 'Reversed, the Sun dims a little: delayed good news, low energy, or optimism that glosses over something real. Look for the small warmth available today.',
    },
  },
  judgement: {
    upright: {
      lead: 'A call to wake up, take stock, and rise into a new chapter.',
      body: 'Judgement is the moment of honest review and release. Forgive what needs forgiving and answer what is calling you.',
    },
    reversed: {
      lead: 'A call is going unanswered, muffled by self-doubt or harsh self-criticism.',
      body: 'Reversed, Judgement shows a reckoning avoided or an inner critic grown too loud. Review your past with mercy and let it teach you.',
    },
  },
  world: {
    upright: {
      lead: 'Completion and wholeness; a cycle closes well.',
      body: 'The World is arrival: the long work integrated and celebrated. Take in what you have finished before you begin again.',
    },
    reversed: {
      lead: 'Something is nearly complete, with a last piece still unfinished.',
      body: 'Reversed, the World shows loose ends, delayed closure, or a shortcut that leaves the circle open. Ask what would let you call this chapter done.',
    },
  },
};

// The API follows Waite's naming, so Strength arrives as "Fortitude" and
// Judgement as "The Last Judgment".
const MAJOR_ALIASES: Record<string, string> = {
  fortitude: 'strength',
  judgment: 'judgement',
  lastjudgment: 'judgement',
  lastjudgement: 'judgement',
};

const MAJOR_DISPLAY_NAMES: Record<string, string> = {
  strength: 'Strength',
  judgement: 'Judgement',
  wheeloffortune: 'Wheel of Fortune',
};

export type TarotSuit = 'wands' | 'cups' | 'swords' | 'pentacles';
type TarotRank =
  | 'ace' | 'two' | 'three' | 'four' | 'five' | 'six' | 'seven'
  | 'eight' | 'nine' | 'ten' | 'page' | 'knight' | 'queen' | 'king';

// What each suit is about, and what a reversal does to it. This is the
// second passage under every minor card.
const SUIT_NOTES: Record<TarotSuit, Oriented<string>> = {
  wands: {
    upright: 'Wands carry fire: drive, creativity, and the will to act.',
    reversed: 'Reversed, the fire of Wands burns low or burns wild: energy blocked, delayed, or scattered.',
  },
  cups: {
    upright: 'Cups carry water: feeling, relationship, and intuition.',
    reversed: 'Reversed, the water of Cups turns inward or spills over: feelings held back, drained, or flooding.',
  },
  swords: {
    upright: 'Swords carry air: thought, truth, and the words we use.',
    reversed: 'Reversed, the air of Swords clouds over or begins to clear: thoughts that tangle, or a hard truth starting to ease.',
  },
  pentacles: {
    upright: 'Pentacles carry earth: work, body, money, and home.',
    reversed: 'Reversed, the earth of Pentacles shifts underfoot: resources, health, or effort out of balance.',
  },
};

const MINORS: Record<TarotSuit, Record<TarotRank, Oriented<string>>> = {
  wands: {
    ace: {
      upright: 'A spark of inspiration and the energy to begin something new.',
      reversed: 'A spark that struggles to catch: delays, low motivation, or an idea waiting for its moment.',
    },
    two: {
      upright: 'Planning ahead and weighing a bold move from a place of strength.',
      reversed: 'Fear of the unknown keeps plans on the table and feet at home.',
    },
    three: {
      upright: 'Early efforts are paying off; look outward and expand.',
      reversed: 'Progress feels slow, and the returns you expected are taking their time.',
    },
    four: {
      upright: 'Celebration, homecoming, and a stable foundation worth enjoying.',
      reversed: 'Tension at home, or a milestone that feels unsettled or uncelebrated.',
    },
    five: {
      upright: 'Friction and competition; many voices pushing at once.',
      reversed: 'Conflict is being avoided or is winding down; look for the common ground.',
    },
    six: {
      upright: 'Recognition, and a win that others can see.',
      reversed: 'Recognition is delayed, or confidence leans too hard on outside approval.',
    },
    seven: {
      upright: 'Standing your ground and defending what you believe.',
      reversed: 'Feeling overwhelmed by pressure and tempted to give up your position.',
    },
    eight: {
      upright: 'Swift movement; news and momentum arrive quickly.',
      reversed: 'Delays, crossed signals, or energy rushing in too many directions.',
    },
    nine: {
      upright: 'Weary and still standing; resilience close to the finish.',
      reversed: 'Exhaustion and guardedness; defenses that have outlived their use.',
    },
    ten: {
      upright: 'Carrying a heavy load; success that has become a burden.',
      reversed: 'Time to set something down, delegate, or admit the load is too much.',
    },
    page: {
      upright: 'Curiosity and enthusiasm for a new idea or adventure.',
      reversed: 'Restless energy with no outlet, or a plan that fizzles before it starts.',
    },
    knight: {
      upright: 'Bold, passionate action and a hunger for adventure.',
      reversed: 'Haste, impatience, or a burst of energy that burns out quickly.',
    },
    queen: {
      upright: 'Warm confidence, courage, and a magnetic, generous presence.',
      reversed: 'Confidence shaken, or warmth turned to jealousy or demand.',
    },
    king: {
      upright: 'Visionary leadership that turns ideas into reality.',
      reversed: 'Leadership turned impulsive or overbearing, with expectations set too high.',
    },
  },
  cups: {
    ace: {
      upright: 'An opening of the heart: new feeling, love, or creative flow.',
      reversed: 'Feelings held in or running empty; the cup needs refilling.',
    },
    two: {
      upright: 'Mutual connection and a partnership of equals.',
      reversed: 'A connection out of balance, or a misunderstanding asking to be mended.',
    },
    three: {
      upright: 'Friendship, celebration, and joy shared in good company.',
      reversed: 'Overindulgence, a friendship strained, or feeling left outside the circle.',
    },
    four: {
      upright: 'Withdrawal and apathy; an offer goes unnoticed while you look inward.',
      reversed: 'Coming out of a slump and noticing what has been offered all along.',
    },
    five: {
      upright: 'Grief over what spilled, while something still stands behind you.',
      reversed: 'Acceptance begins; you turn toward what remains and start to move on.',
    },
    six: {
      upright: 'Nostalgia, innocence, and kindness from the past.',
      reversed: 'Stuck in the past, or ready to leave an old story behind.',
    },
    seven: {
      upright: 'Many options and daydreams; some of them are illusions.',
      reversed: 'The fog thins and one real choice comes into focus.',
    },
    eight: {
      upright: 'Walking away from what no longer fulfills you to seek something deeper.',
      reversed: 'Unsure whether to stay or go, or drifting back to what you already left.',
    },
    nine: {
      upright: 'Contentment and a wish fulfilled; enjoy it.',
      reversed: 'Satisfaction that rings hollow, or wanting more than you need.',
    },
    ten: {
      upright: 'Lasting happiness, harmony, and love at home.',
      reversed: 'Harmony disrupted, or an ideal of family that reality has yet to match.',
    },
    page: {
      upright: 'A tender message, a creative impulse, or a new feeling.',
      reversed: 'Emotional immaturity, a creative block, or feelings kept hidden.',
    },
    knight: {
      upright: 'Romance, charm, and following the heart.',
      reversed: 'Moodiness, unrealistic expectations, or an offer that disappoints.',
    },
    queen: {
      upright: 'Compassion, emotional depth, and intuitive care.',
      reversed: 'Giving too much, absorbing the feelings of others, or losing your own center.',
    },
    king: {
      upright: 'Emotional balance, wisdom, and calm in rough water.',
      reversed: 'Feelings suppressed or used to steer others; calm on the surface only.',
    },
  },
  swords: {
    ace: {
      upright: 'A breakthrough of clarity; a truth cuts through.',
      reversed: 'Clouded thinking, or a truth that is hard to say plainly.',
    },
    two: {
      upright: 'A stalemate; a choice avoided with eyes covered.',
      reversed: 'Indecision breaks, and information you were avoiding comes through.',
    },
    three: {
      upright: 'Heartbreak and painful truth; let it be felt.',
      reversed: 'Pain beginning to heal, or grief held in that needs release.',
    },
    four: {
      upright: 'Rest and recovery; a pause before the next effort.',
      reversed: 'Restlessness or burnout from refusing to rest, or a return after time away.',
    },
    five: {
      upright: 'A win that costs too much; conflict with a hollow victory.',
      reversed: 'Laying down the fight and making amends, or resentment that lingers.',
    },
    six: {
      upright: 'Moving toward calmer water and leaving difficulty behind.',
      reversed: 'A transition resisted, or baggage carried along for the crossing.',
    },
    seven: {
      upright: 'Strategy and stealth; something taken or kept quiet.',
      reversed: 'A secret comes to light, or conscience asks you to come clean.',
    },
    eight: {
      upright: 'Feeling trapped by thoughts; the bindings are looser than they seem.',
      reversed: 'Seeing a way out and freeing yourself from limiting beliefs.',
    },
    nine: {
      upright: 'Worry and sleepless nights; fears grow large in the dark.',
      reversed: 'Anxiety easing, or fears kept secret that need speaking aloud.',
    },
    ten: {
      upright: 'A painful ending and rock bottom; the worst is over.',
      reversed: 'Slow recovery, or resistance to an ending that has already happened.',
    },
    page: {
      upright: 'Curiosity, alertness, and a mind eager for the truth.',
      reversed: 'Hasty words, gossip, or plenty of talk with little follow through.',
    },
    knight: {
      upright: 'Fast, direct action driven by conviction.',
      reversed: 'Rushing in without thought; sharp words and scattered aim.',
    },
    queen: {
      upright: 'Clear boundaries, honesty, and independent thinking.',
      reversed: 'Coldness, bitterness, or judgment clouded by old hurt.',
    },
    king: {
      upright: 'Intellectual authority, fairness, and clear reasoning.',
      reversed: 'Intellect used to control, or logic that leaves out compassion.',
    },
  },
  pentacles: {
    ace: {
      upright: 'A new opportunity for prosperity, health, or stable footing.',
      reversed: 'A missed chance, shaky planning, or a start that lacks firm ground.',
    },
    two: {
      upright: 'Juggling priorities with flexibility and good humor.',
      reversed: 'Overcommitted and off balance; something is about to drop.',
    },
    three: {
      upright: 'Skilled teamwork, and craft recognized by others.',
      reversed: 'Poor collaboration, work unappreciated, or effort that falls short of your skill.',
    },
    four: {
      upright: 'Holding on tightly for security and control.',
      reversed: 'Loosening a tight grip, or money and energy slipping through open hands.',
    },
    five: {
      upright: 'Hardship and feeling left out in the cold; help is nearer than it seems.',
      reversed: 'Recovery from a hard stretch, and a door opening toward help.',
    },
    six: {
      upright: 'Generosity, fair exchange, and giving and receiving in balance.',
      reversed: 'Strings attached, a debt, or giving that has become one sided.',
    },
    seven: {
      upright: 'Patience with a long investment; pause and assess the growth.',
      reversed: 'Impatience with slow results, or effort poured into poor soil.',
    },
    eight: {
      upright: 'Dedicated practice and steady improvement of your craft.',
      reversed: 'Perfectionism, dull repetition, or cutting corners.',
    },
    nine: {
      upright: 'Self-sufficiency and well-earned comfort.',
      reversed: 'Overwork, or comfort that depends too heavily on appearances.',
    },
    ten: {
      upright: 'Lasting wealth, family, and legacy.',
      reversed: 'Family or money tensions, or stability that proves fragile.',
    },
    page: {
      upright: 'A studious beginning and a practical new goal.',
      reversed: 'Procrastination, or a goal with no plan beneath it.',
    },
    knight: {
      upright: 'Reliable, methodical effort that gets the job done.',
      reversed: 'Stuck in routine, plodding, or overly cautious.',
    },
    queen: {
      upright: 'Practical nurture, warmth, and resourcefulness at home.',
      reversed: 'Self-care neglected, or work and home pulling out of balance.',
    },
    king: {
      upright: 'Abundance, security, and steady stewardship.',
      reversed: 'Overattachment to wealth or status, or stubbornness about material things.',
    },
  },
};

const RANK_ALIASES: Record<string, TarotRank> = {
  ace: 'ace', one: 'ace', '1': 'ace',
  two: 'two', '2': 'two',
  three: 'three', '3': 'three',
  four: 'four', '4': 'four',
  five: 'five', '5': 'five',
  six: 'six', '6': 'six',
  seven: 'seven', '7': 'seven',
  eight: 'eight', '8': 'eight',
  nine: 'nine', '9': 'nine',
  ten: 'ten', '10': 'ten',
  page: 'page', knight: 'knight', queen: 'queen', king: 'king',
};

const SUIT_ALIASES: Record<string, TarotSuit> = {
  wands: 'wands', wand: 'wands',
  cups: 'cups', cup: 'cups',
  swords: 'swords', sword: 'swords',
  pentacles: 'pentacles', pentacle: 'pentacles', coins: 'pentacles', coin: 'pentacles',
};

// "The High Priestess" -> "highpriestess"; aliases fold Waite's names in.
export function tarotMajorKey(name: string): string | null {
  const normalized = name.toLowerCase().replace(/^the\s+/, '').replace(/[^a-z]/g, '');
  const key = MAJOR_ALIASES[normalized] ?? normalized;
  return MAJORS[key] ? key : null;
}

function minorParts(name: string): { rank: TarotRank; suit: TarotSuit } | null {
  const match = /^\s*(\w+)\s+of\s+(\w+)\s*$/i.exec(name);
  if (!match) return null;
  const rank = RANK_ALIASES[match[1].toLowerCase()];
  const suit = SUIT_ALIASES[match[2].toLowerCase()];
  return rank && suit ? { rank, suit } : null;
}

// The reading for a card in its drawn orientation, or null for a name this
// deck does not know (the view then falls back to the API's own text).
export function tarotReadingFor(name: string, reversed: boolean): TarotReading | null {
  const orientation = reversed ? 'reversed' : 'upright';
  const majorKey = tarotMajorKey(name);
  if (majorKey) return MAJORS[majorKey][orientation];
  const minor = minorParts(name);
  if (!minor) return null;
  return {
    lead: MINORS[minor.suit][minor.rank][orientation],
    body: SUIT_NOTES[minor.suit][orientation],
  };
}

// The name most readers know the card by: "Fortitude" reads as Strength.
export function tarotDisplayName(name: string): string {
  const majorKey = tarotMajorKey(name);
  return (majorKey && MAJOR_DISPLAY_NAMES[majorKey]) || name;
}
