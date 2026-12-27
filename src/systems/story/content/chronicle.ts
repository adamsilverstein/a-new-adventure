import type { Facts, Storylet } from '../storylets';

const fell = { lastCause: 'died', lastPlace: { exists: true } } as const;
const river = (name: string, when: Storylet['when'], extra: Partial<Storylet> = {}): Storylet => ({
	id: `chronicle.river.${name}`,
	channel: 'chronicle',
	when,
	line: `story.chronicle.river.${name}`,
	...extra,
});

/**
 * The river (M3a). A death there outranks the forest's lines (three conditions to their two);
 * the river's turn, the bridge and the river seal outrank that (four or more), so the card
 * announces them on the generation they happen. The bridge states come from #277.
 */
const RIVER: Storylet[] = [
	river('fell', { ...fell, lastArea: 'river' }),
	river('fell-alt', { ...fell, lastArea: 'river' }),
	river('coins', { lastCause: 'died', lastArea: 'river', lastCoinsLost: { gte: 1 } }),
	river('first', { ...fell, lastArea: 'river', lastAreaDeaths: 1 }, { once: true }),
	// The river's turn (D37): named when an heir has seen one of its rooms.
	river('flood-seen', { ...fell, riverTurn: 'flood', riverTurnPlace: { exists: true } }),
	river('flood-seen-alt', { ...fell, riverTurn: 'flood', riverTurnPlace: { exists: true } }),
	river('flood', { ...fell, riverTurn: 'flood', riverTurnPlace: { exists: false } }),
	river('silt-seen', { ...fell, riverTurn: 'silt', riverTurnPlace: { exists: true } }),
	river('silt', { ...fell, riverTurn: 'silt', riverTurnPlace: { exists: false } }),
	// The bridge answers the troll at the next handoff.
	river('mended-spared', { ...fell, 'room:ruined-bridge': 'mended', 'guardian:troll:spared': { gte: 1 } }, { once: true }),
	river('mended-paid', { ...fell, 'room:ruined-bridge': 'mended', 'guardian:troll:paid': { gte: 1 }, 'guardian:troll:spared': 0 }, { once: true }),
	river('fallen', { ...fell, 'room:ruined-bridge': 'fallen', 'guardian:troll:slain': { gte: 1 } }, { once: true }),
	river('ford', { ...fell, 'room:ruined-bridge': 'fallen' }, { cooldown: 3 }),
	// The river seal: once when it first lies open, then now and then.
	river('seal', { ...fell, 'seal:river-seal': true, sealsBroken: { gte: 2 } }, { once: true }),
	river('seal-open', { ...fell, 'seal:river-seal': true }, { cooldown: 2 }),
];

/**
 * Chronicle lines for the generation card: one per generation, the most
 * specific match wins. Every line after a death says where the last heir fell.
 */
export const CHRONICLE: Storylet[] = [
	{ id: 'chronicle.once-upon', channel: 'chronicle', when: { generation: 1 }, line: 'story.chronicle.once-upon', once: true },
	{ id: 'chronicle.fell', channel: 'chronicle', when: { lastCause: 'died' }, line: 'story.chronicle.fell' },
	{ id: 'chronicle.lost', channel: 'chronicle', when: { lastCause: 'died', lastPlace: { exists: false } }, line: 'story.chronicle.lost' },
	{ id: 'chronicle.fell-alt', channel: 'chronicle', when: { lastCause: 'died' }, line: 'story.chronicle.fell-alt' },
	{ id: 'chronicle.came-home', channel: 'chronicle', when: { lastCause: 'banked' }, line: 'story.chronicle.came-home' },
	{ id: 'chronicle.home-shield', channel: 'chronicle', when: { lastCause: 'banked' }, line: 'story.chronicle.home-shield' },
	{ id: 'chronicle.home-tale', channel: 'chronicle', when: { lastCause: 'banked' }, line: 'story.chronicle.home-tale' },
	{ id: 'chronicle.home-first', channel: 'chronicle', when: { lastCause: 'banked', deaths: { gte: 1 } }, line: 'story.chronicle.home-first', once: true },
	{ id: 'chronicle.home-twice', channel: 'chronicle', when: { lastCause: 'banked', elderCause: 'banked' }, line: 'story.chronicle.home-twice', cooldown: 2 },
	{ id: 'chronicle.fell-home', channel: 'chronicle', when: { lastCause: 'died', lastRoom: 'village' }, line: 'story.chronicle.fell-home' },
	{ id: 'chronicle.fell-forest', channel: 'chronicle', when: { lastCause: 'died', lastArea: 'forest' }, line: 'story.chronicle.fell-forest' },
	{ id: 'chronicle.left-coins', channel: 'chronicle', when: { lastCause: 'died', lastCoinsLost: { gte: 1 } }, line: 'story.chronicle.left-coins' },
	// Half weight (#323): since #295 a seen room changes at most handoffs, and the card names it anyway (chronicleChanges).
	{ id: 'chronicle.remembers', channel: 'chronicle', when: { lastCause: 'died', changedElsewhere: true }, line: 'story.chronicle.remembers', weight: 0.5 },
	{ id: 'chronicle.elders', channel: 'chronicle', when: { lastCause: 'died', generation: { gte: 3 } }, line: 'story.chronicle.elders' },
	{ id: 'chronicle.twice', channel: 'chronicle', when: { lastCause: 'died', lastRoomDeaths: { gte: 2 }, generation: { gte: 3 } }, line: 'story.chronicle.twice', once: true },
	{ id: 'chronicle.stash', channel: 'chronicle', when: { lastCause: 'died', stashesWaiting: { gte: 1 }, generation: { gte: 3 } }, line: 'story.chronicle.stash', once: true },
	{ id: 'chronicle.mercy', channel: 'chronicle', when: { lastCause: 'died', 'guardian:old-stag:spared': { gte: 1 }, sealsBroken: 0 }, line: 'story.chronicle.mercy', cooldown: 2 },
	{ id: 'chronicle.fawn', channel: 'chronicle', when: { lastCause: 'died', 'guardian:old-stag:slain': { gte: 1 }, sealsBroken: 0 }, line: 'story.chronicle.fawn', cooldown: 2 },
	{ id: 'chronicle.seal-open', channel: 'chronicle', when: { lastCause: 'died', sealsBroken: { gte: 1 } }, line: 'story.chronicle.seal-open', cooldown: 2 },
	...RIVER,
];

/**
 * String keys of the sentences that name what changed on the generation card
 * (QA P6), for a line that doesn't already: so a stranger who skips the note
 * and the map still learns where to look. Only rooms an heir has seen are
 * named, since the map can show them; the rest are owned up to without a
 * name (#212). Empty when nothing changed at this handoff.
 */
export function chronicleChanges(lineTemplate: string, facts: Readonly<Facts>): string[] {
	const keys: string[] = [];
	const unseen = typeof facts.changedUnseen === 'number' && facts.changedUnseen > 0;
	const named = typeof facts.changedPlace === 'string';
	if (named && !lineTemplate.includes('{changedPlace}')) {
		const others = typeof facts.changedOthers === 'number' ? facts.changedOthers : 0;
		keys.push(others === 0 ? 'story.chronicle.changed.one' : others === 1 ? 'story.chronicle.changed.two' : 'story.chronicle.changed.more');
	}
	if (unseen) keys.push(named ? 'story.chronicle.changed.unseen' : 'story.chronicle.changed.unseen-only');
	return keys;
}

export const CHRONICLE_STRINGS: Record<string, string> = {
	'story.chronicle.once-upon': 'Once upon a time, {heir} set out to find the founder\'s treasure.',
	'story.chronicle.fell': '{lastHeir} fell in the {lastPlace}. Now {heir} takes up the sword.',
	'story.chronicle.lost': '{lastHeir} did not come home. Now {heir} takes up the sword.',
	'story.chronicle.fell-alt': 'The {lastPlace} was as far as {lastHeir} got. {heir} will go further.',
	'story.chronicle.came-home': '{lastHeir} came home with full pockets and grew old by the fire. {heir} sets out next.',
	'story.chronicle.home-shield': '{lastHeir} hung up the sword, and made a shield by the fire. {heir} takes them both.',
	'story.chronicle.home-tale': '{lastHeir} lived to tell the tale, and told it every winter. Now {heir} goes to find another.',
	'story.chronicle.home-first': 'The road did not keep {lastHeir}. {heir} grew up on the stories, and sets out to see if they are true.',
	'story.chronicle.home-twice': 'First {elderHeir} came home, and then {lastHeir}. The fire has not gone out. {heir} takes up the sword.',
	'story.chronicle.fell-home': '{lastHeir} fell within sight of home, in the {lastPlace}. The village keeps watch for {heir}.',
	'story.chronicle.fell-forest': '{lastHeir} fell under the old trees of the {lastPlace}. The forest will remember.',
	'story.chronicle.left-coins': '{lastHeir} fell in the {lastPlace}, coins still in the pouch. They wait there for {heir}.',
	'story.chronicle.remembers': '{lastHeir} fell in the {lastPlace}, and the kingdom remembers. The {changedPlace} is not as it was.',
	// Added to any card line that doesn't name a changed place itself (see chronicleChanges).
	'story.chronicle.changed.one': 'The {changedPlace} has changed.',
	'story.chronicle.changed.two': 'The {changedPlace} and one other place have changed.',
	'story.chronicle.changed.more': 'The {changedPlace} and {changedOthers} other places have changed.',
	// Rooms no heir has entered: the map can't show them, so the card doesn't name them.
	'story.chronicle.changed.unseen': 'Somewhere no heir has been, something has changed too.',
	'story.chronicle.changed.unseen-only': 'Somewhere no heir has been, something has changed.',
	// heirLine ends with lastHeir, so the place belongs to them alone (#212).
	'story.chronicle.elders': 'First {heirLine}, who fell in the {lastPlace}. Now the tale is {heir}\'s to carry.',
	'story.chronicle.twice': 'Twice now the {lastPlace} has taken one of the family. {heir} walks in carefully.',
	'story.chronicle.stash': '{lastHeir} fell in the {lastPlace}. Somewhere, an old chest has waited long enough for {heir}.',
	'story.chronicle.mercy': '{lastHeir} fell in the {lastPlace}. Deep in the forest, the Old Stag remembers a mercy.',
	'story.chronicle.fawn': '{lastHeir} fell in the {lastPlace}. The Old Stag\'s fawn has grown watchful.',
	'story.chronicle.seal-open': 'The forest seal lies open. {lastHeir} fell in the {lastPlace}, but the way is clear for {heir}.',
	// The river (M3a).
	'story.chronicle.river.fell': '{lastHeir} fell in the {lastPlace}, and the river ran on. Now {heir} takes the waystone north.',
	'story.chronicle.river.fell-alt': '{lastHeir} fell in the {lastPlace}, where the water runs loud. {heir} goes to finish the crossing.',
	'story.chronicle.river.coins': '{lastHeir} fell in the {lastPlace}, coins and all. They wait by the water for {heir}.',
	'story.chronicle.river.first': '{lastHeir} was the first of the family to fall by the river, in the {lastPlace}. {heir} will cross it.',
	'story.chronicle.river.flood-seen': '{lastHeir} fell in the {lastPlace}. Then the river rose, and the {riverTurnPlace} went under water.',
	'story.chronicle.river.flood-seen-alt': 'After {lastHeir} fell in the {lastPlace}, the river rose. The {riverTurnPlace} lies under water now.',
	'story.chronicle.river.flood': '{lastHeir} fell in the {lastPlace}. That season the river rose and spilled over its banks.',
	'story.chronicle.river.silt-seen': '{lastHeir} fell in the {lastPlace}. The river sank back and left silt over the {riverTurnPlace}.',
	'story.chronicle.river.silt': '{lastHeir} fell in the {lastPlace}. The floodwater sank away and left new ground behind.',
	'story.chronicle.river.mended-spared': '{lastHeir} fell in the {lastPlace}. The troll the family spared has mended its bridge.',
	'story.chronicle.river.mended-paid': '{lastHeir} fell in the {lastPlace}. The toll is paid, and the troll has mended its bridge.',
	'story.chronicle.river.fallen': '{lastHeir} fell in the {lastPlace}. The troll is gone, and its bridge has fallen into the river.',
	'story.chronicle.river.ford': '{lastHeir} fell in the {lastPlace}. With the bridge gone, {heir} must take the old ford.',
	'story.chronicle.river.seal': '{lastHeir} fell in the {lastPlace}, but the river seal lies open. Beyond it, the castle waits.',
	'story.chronicle.river.seal-open': 'Both seals lie open now. {lastHeir} fell in the {lastPlace}, and {heir} goes on north.',
};
