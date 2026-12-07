import { tarotDisplayName, tarotMajorKey, tarotReadingFor } from '../lib/content/tarot';

// Names exactly as the tarot API sends them (Waite's naming for the majors).
const MAJORS = [
  'The Fool', 'The Magician', 'The High Priestess', 'The Empress', 'The Emperor',
  'The Hierophant', 'The Lovers', 'The Chariot', 'Fortitude', 'The Hermit',
  'Wheel Of Fortune', 'Justice', 'The Hanged Man', 'Death', 'Temperance',
  'The Devil', 'The Tower', 'The Star', 'The Moon', 'The Sun',
  'The Last Judgment', 'The World',
];
const RANKS = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Page', 'Knight', 'Queen', 'King'];
const SUITS = ['Wands', 'Cups', 'Swords', 'Pentacles'];
const MINORS = SUITS.flatMap(suit => RANKS.map(rank => `${rank} of ${suit}`));
const DECK = [...MAJORS, ...MINORS];

describe('tarot readings', () => {
  it('covers all 78 cards in both orientations', () => {
    expect(DECK).toHaveLength(78);
    for (const name of DECK) {
      for (const reversed of [false, true]) {
        const reading = tarotReadingFor(name, reversed);
        expect(reading).not.toBeNull();
        expect(reading!.lead.length).toBeGreaterThan(20);
        expect(reading!.body.length).toBeGreaterThan(20);
      }
    }
  });

  it('gives a reversal its own reading', () => {
    for (const name of DECK) {
      expect(tarotReadingFor(name, true)!.lead).not.toBe(tarotReadingFor(name, false)!.lead);
    }
    expect(tarotReadingFor('The Magician', true)!.body).toMatch(/^Reversed/);
  });

  it('no two cards share a lead', () => {
    const leads = DECK.flatMap(name => [false, true].map(r => tarotReadingFor(name, r)!.lead));
    expect(new Set(leads).size).toBe(leads.length);
  });

  it("folds Waite's older names into the modern ones", () => {
    expect(tarotMajorKey('Fortitude')).toBe('strength');
    expect(tarotMajorKey('The Last Judgment')).toBe('judgement');
    expect(tarotDisplayName('Fortitude')).toBe('Strength');
    expect(tarotDisplayName('The Last Judgment')).toBe('Judgement');
    expect(tarotDisplayName('Wheel Of Fortune')).toBe('Wheel of Fortune');
    expect(tarotDisplayName('Three of Cups')).toBe('Three of Cups');
  });

  it('returns null for a name outside the deck', () => {
    expect(tarotReadingFor('The Jester', false)).toBeNull();
    expect(tarotReadingFor('Wheel of Cups', true)).toBeNull();
    expect(tarotDisplayName('The Jester')).toBe('The Jester');
  });

  it('keeps the house copy rules', () => {
    for (const name of DECK) {
      for (const reversed of [false, true]) {
        const { lead, body } = tarotReadingFor(name, reversed)!;
        const text = `${lead} ${body}`;
        expect(text).not.toMatch(/—/);
        expect(text).not.toMatch(/\bactually\b/i);
        expect(text).not.toMatch(/, not /);
      }
    }
  });
});
