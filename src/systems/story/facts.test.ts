import { describe, expect, it } from 'vitest';
import { newRunState } from '@core/entities';
import { newKingdom } from '@core/kingdom';
import { ROOMS } from '../world/rooms';
import { buildFacts, lineVars } from './facts';
import { threeGenerations } from './fixtures/three-generations';

describe('buildFacts', () => {
	it('flattens a three-generation save into facts', () => {
		const run = { ...newRunState(), pouch: 7, roomsVisited: ['village', 'pot-corridor'] };
		expect(buildFacts(threeGenerations(), ROOMS, run)).toEqual({
			generation: 3,
			heir: 'Cedric',
			bank: 40,
			heirs: 2,
			deaths: 2,
			'deaths:pot-corridor': 1,
			'deaths:forest-edge': 1,
			founder: 'Aldric',
			lastHeir: 'Brenna',
			lastCause: 'died',
			lastCoinsLost: 12,
			lastCoinsBanked: 0,
			lastRoom: 'forest-edge',
			// Room names come from world/'s string table, absent in a unit test.
			lastPlace: 'room.forest-edge',
			lastArea: 'forest',
			lastAreaDeaths: 1,
			lastRoomDeaths: 1,
			lastRoomDeathsWord: 'One',
			lastRelicWaiting: true,
			lastFound: 'ember-charm',
			heirLine: 'Aldric, then Brenna',
			elderHeir: 'Aldric',
			elderCause: 'died',
			elderRoom: 'pot-corridor',
			elderPlace: 'room.pot-corridor',
			'room:village': 'base',
			'visited:village': true,
			'room:pot-corridor': 'overgrown',
			'visited:pot-corridor': true,
			'room:pot-corridor:changed': 2,
			'room:forest-edge': 'trampled',
			'visited:forest-edge': true,
			'room:forest-edge:changed': 3,
			'room:old-shrine': 'base',
			changedPlace: 'room.forest-edge',
			changedOthers: 0,
			changedRooms: 2,
			changedThisGeneration: 1,
			roomsVisited: 3,
			relics: 1,
			relicCoins: 12,
			'relic:forest-edge': true,
			items: 2,
			finds: 3,
			'item:founders-gauntlets': 1,
			'item:ember-charm': 2,
			stashesHidden: 1,
			stashesWaiting: 1,
			stashesOpened: 0,
			stashHider: 'Aldric',
			stashPlace: 'room.old-shrine',
			'guardian:old-stag:met': 1,
			'guardian:old-stag:spared': 1,
			'guardian:old-stag:slain': 0,
			'guardian:old-stag:disposition': 'friendly',
			'guardian:old-stag:last': 'spared',
			'guardian:old-stag:paid': 0,
			'guardian:old-stag:gifted': false,
			guardiansSpared: 1,
			guardiansSlain: 0,
			'seal:forest-seal': false,
			sealsBroken: 0,
			danger: 0,
			riverTurns: 0,
			pouch: 7,
			runRooms: 2,
		});
	});

	it("names who paid, spared or slew a guardian last, and this generation's ending (#278)", () => {
		const save = threeGenerations();
		save.guardians.troll = {
			met: [1, 2, 3],
			fought: 1,
			spared: 1,
			slain: 0,
			paid: 1,
			gifted: true,
			lastOutcome: 'passed',
			disposition: 'friendly',
			deeds: [
				{ generation: 1, heirName: 'Aldric', outcome: 'paid' },
				{ generation: 2, heirName: 'Brenna', outcome: 'spared' },
				{ generation: 3, heirName: 'Cedric', outcome: 'passed' },
			],
		};
		const f = buildFacts(save, ROOMS);
		expect(f).toMatchObject({ 'guardian:troll:paid': 1, 'guardian:troll:gifted': true, 'guardian:troll:now': 'passed', trollPayer: 'Aldric', trollSparer: 'Brenna' });
		expect(f).not.toHaveProperty('trollSlayer');
		expect(lineVars(f)).toMatchObject({ trollPayer: 'Aldric', trollSparer: 'Brenna' });
		// A guardian id with a dash: `old-stag` names `oldStagSparer`. An earlier generation's ending is not `now`.
		save.guardians['old-stag']!.deeds = [{ generation: 2, heirName: 'Brenna', outcome: 'spared' }];
		expect(buildFacts(save, ROOMS)).toMatchObject({ oldStagSparer: 'Brenna' });
		expect(buildFacts(save, ROOMS)).not.toHaveProperty('guardian:old-stag:now');
	});

	it('names a changed room other than where the last heir fell, and counts the rest', () => {
		const save = threeGenerations();
		save.rooms['well-yard'] = { stateId: 'flooded', changedInGeneration: 3, visited: true, cleared: [], scuffs: [] };
		const f = buildFacts(save, ROOMS);
		expect(f.lastRoom).toBe('forest-edge');
		expect(f.changedPlace).toBe('room.well-yard');
		expect(f.changedOthers).toBe(1);
	});

	it('leaves the last heir out for the founder', () => {
		const f = buildFacts(newKingdom('k', 1), ROOMS);
		expect(f).toMatchObject({ generation: 1, heir: 'Aldric', deaths: 0, changedRooms: 0 });
		expect(f.lastHeir).toBeUndefined();
		expect(f.pouch).toBeUndefined();
	});

	it('counts an M1 item with no recorded find as one copy', () => {
		const save = { ...newKingdom('k', 1), items: ['founders-gauntlets'] };
		expect(buildFacts(save, ROOMS)['item:founders-gauntlets']).toBe(1);
	});
});

describe('lineVars', () => {
	it('keeps plain-named text and numbers for placeholders', () => {
		expect(lineVars({ heir: 'Cedric', deaths: 2, 'room:village': 'base', 'visited:village': true, sealed: false })).toEqual({ heir: 'Cedric', deaths: 2 });
	});
});
