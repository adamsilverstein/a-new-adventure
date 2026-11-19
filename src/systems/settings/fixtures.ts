import type { KingdomSave, RoomRecord } from '@core/kingdom';

const room = (stateId = 'base', changedInGeneration = 0): RoomRecord => ({ stateId, changedInGeneration, visited: true, cleared: [], scuffs: [] });
const look = (seed: number, age: 'young' | 'adult' | 'old') => ({ seed, age, params: {} });

/**
 * A three-generation kingdom for the family tree and map: Aldric fell in the
 * pot corridor, Bren spared the stag, broke the seal and fell by the well,
 * and Cael is on their run.
 * Uses the M2 history fields; tests strip them to check the M1 fallback.
 * Type imports only, so Playwright specs can import it too.
 */
export function threeGenerations(kingdomId = 'family-fixture'): KingdomSave {
	return {
		version: 1,
		kingdomId,
		seed: 7,
		generation: 3,
		heir: { name: 'Cael', generation: 3, look: look(303, 'young') },
		bank: 64,
		inheritedChest: { itemId: null, note: null, opened: true },
		rooms: {
			village: room(),
			'pot-corridor': room('collapsed', 2),
			'dash-gap': room(),
			'cracked-wall': room(),
			'back-alley': room(),
			'market-street': room('opened-wall', 2),
			'well-yard': room('flooded', 3),
			'forest-edge': room(),
			'bramble-path': room(),
			'ember-hollow': room(),
			'old-shrine': room(),
		},
		relics: [{ id: 'relic-2', roomId: 'well-yard', position: { x: 1, y: 0, z: 2 }, coins: 18, generation: 2, heirName: 'Bren' }],
		items: ['founders-gauntlets', 'ember-charm'],
		finds: [
			{ itemId: 'founders-gauntlets', generation: 1, heirName: 'Aldric', roomId: 'village', source: 'inherited-chest' },
			{ itemId: 'ember-charm', generation: 2, heirName: 'Bren', roomId: 'ember-hollow', source: 'chest' },
		],
		stashes: [
			{
				id: 'stash-1',
				roomId: 'old-shrine',
				propId: 'stash-chest',
				itemId: 'ancestor-blade',
				position: { x: 0, y: 0, z: -3 },
				hiddenBy: { name: 'Aldric', generation: 1, look: look(101, 'adult') },
				opensFrom: 3,
				opened: false,
			},
		],
		seals: { 'seal-stone': { broken: true, generation: 2, heirName: 'Bren', outcome: 'spared' } },
		waystones: {},
		regionEvents: [],
		systems: {},
		guardians: { 'old-stag': { met: [2], fought: 1, spared: 1, slain: 0, paid: 0, gifted: false, lastOutcome: 'spared', disposition: 'wary' } },
		history: [
			{
				generation: 1,
				heirName: 'Aldric',
				cause: 'died',
				roomId: 'pot-corridor',
				coinsBanked: 40,
				coinsLost: 0,
				look: look(101, 'adult'),
				changes: [
					{ roomId: 'pot-corridor', from: 'base', to: 'collapsed', reason: 'died' },
					{ roomId: 'market-street', from: 'base', to: 'opened-wall', reason: 'smashed' },
				],
				finds: ['founders-gauntlets'],
			},
			{
				generation: 2,
				heirName: 'Bren',
				cause: 'died',
				roomId: 'well-yard',
				coinsBanked: 24,
				coinsLost: 18,
				look: look(202, 'old'),
				changes: [{ roomId: 'well-yard', from: 'base', to: 'flooded', reason: 'died' }],
				finds: ['ember-charm'],
			},
		],
	};
}

/**
 * The same kingdom two generations on, across two regions: Cael paid the
 * troll's toll and fell at the weir, Della passed the troll, broke the river
 * seal and fell at the old ford, then the river rose over four rooms. Edmund
 * is on their run. The stag keeps its M2 memory (no `deeds`); the troll has them.
 */
export function twoRegions(kingdomId = 'river-fixture'): KingdomSave {
	const save = threeGenerations(kingdomId);
	save.generation = 5;
	save.heir = { name: 'Edmund', generation: 5, look: look(505, 'adult') };
	Object.assign(save.rooms, {
		'woodcutter-camp': room(),
		'thorn-maze': room(),
		'stag-approach': room(),
		'guardian-glade': room(),
		'seal-stone': room(),
		'willow-gate': room('flooded', 5),
		'reed-shallows': room('flooded', 5),
		'mill-race': room(),
		'ferry-landing': room(),
		'toll-house': room('flooded', 5),
		'bridge-foot': room('garden', 4),
		'stepping-stones': room(),
		weir: room('collapsed', 4),
		'otter-holt': room(),
		'ruined-bridge': room('mended', 4),
		'old-ford': room('flooded', 5),
		'river-seal': room('overgrown', 5),
	});
	save.relics.push({ id: 'relic-3', roomId: 'weir', position: { x: 0, y: 0, z: 1 }, coins: 12, generation: 3, heirName: 'Cael' });
	save.items.push('reed-whistle');
	save.finds.push({ itemId: 'reed-whistle', generation: 3, heirName: 'Cael', roomId: 'heron-island', source: 'shrine' });
	save.seals['river-seal'] = { broken: true, generation: 4, heirName: 'Della', outcome: 'passed' };
	save.guardians.troll = {
		met: [3, 4],
		fought: 0,
		spared: 0,
		slain: 0,
		paid: 1,
		gifted: false,
		lastOutcome: 'passed',
		disposition: 'friendly',
		deeds: [
			{ generation: 3, heirName: 'Cael', outcome: 'paid' },
			{ generation: 4, heirName: 'Della', outcome: 'passed' },
		],
	};
	save.regionEvents = [{ area: 'river', kind: 'flood', generation: 5, rooms: ['willow-gate', 'reed-shallows', 'toll-house', 'old-ford'] }];
	save.history.push(
		{
			generation: 3,
			heirName: 'Cael',
			cause: 'died',
			roomId: 'weir',
			coinsBanked: 30,
			coinsLost: 12,
			look: look(303, 'young'),
			changes: [
				{ roomId: 'ruined-bridge', from: 'base', to: 'mended', reason: 'paid' },
				{ roomId: 'bridge-foot', from: 'base', to: 'garden', reason: 'paid' },
				{ roomId: 'weir', from: 'base', to: 'collapsed', reason: 'died' },
			],
			finds: ['reed-whistle'],
		},
		{
			generation: 4,
			heirName: 'Della',
			cause: 'died',
			roomId: 'old-ford',
			coinsBanked: 22,
			coinsLost: 0,
			look: look(404, 'old'),
			changes: [{ roomId: 'river-seal', from: 'base', to: 'overgrown', reason: 'time' }],
			finds: [],
		},
	);
	return save;
}

/**
 * twoRegions with the river items in hand, each got the way its family-tree
 * line says: Della took the feather and the moth from their chests and the
 * skipping stone from the Heron island shrine; Edmund was given the ferryman's
 * coin and the troll's bridge iron, and took the willow band from the shrine.
 * Edmund's second lantern moth came out of a stash, not the otter holt's chest
 * the moth's line names, so that one reads "Found the lantern moth".
 */
export function riverFinds(kingdomId = 'river-finds'): KingdomSave {
	const save = twoRegions(kingdomId);
	const find = (itemId: string, generation: number, heirName: string, roomId: string, source: KingdomSave['finds'][number]['source']) => {
		if (!save.items.includes(itemId)) save.items.push(itemId);
		save.finds.push({ itemId, generation, heirName, roomId, source });
	};
	Object.assign(save.rooms, { 'fishers-hut': room(), 'heron-island': room() });
	find('kingfisher-feather', 4, 'Della', 'fishers-hut', 'chest');
	find('lantern-moth', 4, 'Della', 'otter-holt', 'chest');
	find('skipping-stone', 4, 'Della', 'heron-island', 'shrine');
	save.history[3]!.finds = ['kingfisher-feather', 'lantern-moth', 'skipping-stone'];
	find('ferrymans-coin', 5, 'Edmund', 'ferry-landing', 'gift');
	find('bridge-iron', 5, 'Edmund', 'ruined-bridge', 'gift');
	find('willow-band', 5, 'Edmund', 'heron-island', 'shrine');
	find('lantern-moth', 5, 'Edmund', 'old-shrine', 'stash');
	return save;
}

/**
 * twoRegions with a lost pouch and an unopened chest together in four rooms,
 * so each carries both map marks: one with no tell, two with a tell, and the
 * longest name on the map (#375).
 */
export function twoMarks(kingdomId = 'two-marks'): KingdomSave {
	const save = twoRegions(kingdomId);
	for (const [i, roomId] of ['market-street', 'woodcutter-camp', 'reed-shallows', 'toll-house'].entries()) {
		save.relics.push({ id: `relic-mark-${i}`, roomId, position: { x: 0, y: 0, z: 0 }, coins: 5 + i, generation: 4, heirName: 'Della' });
		save.stashes.push({ ...save.stashes[0]!, id: `stash-mark-${i}`, roomId });
	}
	return save;
}
