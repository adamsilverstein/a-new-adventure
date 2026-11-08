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
