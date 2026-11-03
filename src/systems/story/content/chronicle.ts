import type { Facts, Storylet } from '../storylets';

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
	{ id: 'chronicle.fell-home', channel: 'chronicle', when: { lastCause: 'died', lastRoom: 'village' }, line: 'story.chronicle.fell-home' },
	{ id: 'chronicle.fell-forest', channel: 'chronicle', when: { lastCause: 'died', lastArea: 'forest' }, line: 'story.chronicle.fell-forest' },
	{ id: 'chronicle.left-coins', channel: 'chronicle', when: { lastCause: 'died', lastCoinsLost: { gte: 1 } }, line: 'story.chronicle.left-coins' },
	{ id: 'chronicle.remembers', channel: 'chronicle', when: { lastCause: 'died', changedElsewhere: true }, line: 'story.chronicle.remembers' },
	{ id: 'chronicle.elders', channel: 'chronicle', when: { lastCause: 'died', generation: { gte: 3 } }, line: 'story.chronicle.elders' },
	{ id: 'chronicle.twice', channel: 'chronicle', when: { lastCause: 'died', lastRoomDeaths: { gte: 2 }, generation: { gte: 3 } }, line: 'story.chronicle.twice', once: true },
	{ id: 'chronicle.stash', channel: 'chronicle', when: { lastCause: 'died', stashesWaiting: { gte: 1 }, generation: { gte: 3 } }, line: 'story.chronicle.stash', once: true },
	{ id: 'chronicle.mercy', channel: 'chronicle', when: { lastCause: 'died', guardiansSpared: { gte: 1 }, sealsBroken: 0 }, line: 'story.chronicle.mercy', cooldown: 2 },
	{ id: 'chronicle.fawn', channel: 'chronicle', when: { lastCause: 'died', guardiansSlain: { gte: 1 }, sealsBroken: 0 }, line: 'story.chronicle.fawn', cooldown: 2 },
	{ id: 'chronicle.seal-open', channel: 'chronicle', when: { lastCause: 'died', sealsBroken: { gte: 1 } }, line: 'story.chronicle.seal-open', cooldown: 2 },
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
};
