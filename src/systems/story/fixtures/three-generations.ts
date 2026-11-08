import { newKingdom, type KingdomSave } from '@core/kingdom';

const look = { seed: 1, age: 'adult' as const, params: {} };

/** A kingdom on its third heir: Aldric fell in the pot corridor, Brenna at the forest edge. */
export function threeGenerations(): KingdomSave {
	const save = newKingdom('fixture', 11);
	return {
		...save,
		generation: 3,
		heir: { name: 'Cedric', generation: 3, look },
		bank: 40,
		rooms: {
			village: { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] },
			'pot-corridor': { stateId: 'overgrown', changedInGeneration: 2, visited: true, cleared: [], scuffs: [] },
			'forest-edge': { stateId: 'trampled', changedInGeneration: 3, visited: true, cleared: [], scuffs: [] },
			'old-shrine': { stateId: 'base', changedInGeneration: 0, visited: false, cleared: [], scuffs: [] },
		},
		relics: [{ id: 'relic-2', roomId: 'forest-edge', position: { x: 1, y: 0, z: 2 }, coins: 12, generation: 2, heirName: 'Brenna' }],
		items: ['founders-gauntlets', 'ember-charm'],
		finds: [
			{ itemId: 'founders-gauntlets', generation: 1, heirName: 'Aldric', roomId: 'village', source: 'inherited-chest' },
			{ itemId: 'ember-charm', generation: 2, heirName: 'Brenna', roomId: 'ember-hollow', source: 'chest' },
			{ itemId: 'ember-charm', generation: 2, heirName: 'Brenna', roomId: 'mushroom-ring', source: 'shrine' },
		],
		stashes: [
			{ id: 'stash-1', roomId: 'old-shrine', propId: 'stash-chest', itemId: 'ancestor-blade', position: { x: 0, y: 0, z: 0 }, hiddenBy: { name: 'Aldric', generation: 1, look }, opensFrom: 3, opened: false },
		],
		guardians: { 'old-stag': { met: [2], fought: 1, spared: 1, slain: 0, paid: 0, gifted: false, lastOutcome: 'spared', disposition: 'friendly' } },
		seals: { 'forest-seal': { broken: false, generation: null, heirName: null, outcome: null } },
		history: [
			{ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'pot-corridor', coinsBanked: 40, coinsLost: 0 },
			{ generation: 2, heirName: 'Brenna', cause: 'died', roomId: 'forest-edge', coinsBanked: 0, coinsLost: 12, finds: ['ember-charm', 'ember-charm'] },
		],
	};
}
