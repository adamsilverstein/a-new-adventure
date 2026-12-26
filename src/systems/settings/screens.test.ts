import { readFileSync } from 'node:fs';
import { newKingdom } from '@core/kingdom';
import { describe, expect, it } from 'vitest';
import { RIVER_NAMES, ROOMS, type RoomDef } from '../world/rooms';
import { registerStrings, t } from '@core/strings';
import { familyTree } from './family';
import { GUARDIAN_LINES, TREE_LINES, coinLines, describeRoom, findLine, guardianLine, sealLine, turnLine } from './screens';
import { registerSettingsStrings } from './strings';
import { riverFinds, threeGenerations, twoRegions } from './fixtures';
import { layoutRooms, mapBands, mapRooms } from './mapgrid';

describe('familyTree', () => {
	it('lists three heirs, oldest first, with how each fell and what they changed and found', () => {
		const tree = familyTree(threeGenerations(), ROOMS);
		expect(tree.map((h) => [h.generation, h.name, h.fate, h.roomId])).toEqual([
			[1, 'Aldric', 'died', 'pot-corridor'],
			[2, 'Bren', 'died', 'well-yard'],
			[3, 'Cael', 'living', null],
		]);
		expect(tree[0].changes.map((c) => [c.roomId, c.to, c.reason])).toEqual([
			['pot-corridor', 'collapsed', 'died'],
			['market-street', 'opened-wall', 'smashed'],
		]);
		expect(tree[0]).toMatchObject({ finds: [{ itemId: 'founders-gauntlets', source: 'inherited-chest', roomId: 'village' }], stashed: 'ancestor-blade', guardians: [], coinsBanked: 40 });
		expect(tree[1]).toMatchObject({ finds: [{ itemId: 'ember-charm', source: 'chest', roomId: 'ember-hollow' }], guardians: [{ guardianId: 'old-stag', area: 'forest', outcome: 'spared' }], seals: [{ sealId: 'seal-stone', area: 'forest' }], coinsLost: 18 });
		expect(tree.map((h) => h.seals.length)).toEqual([0, 1, 0]);
		expect(tree[1].look).toMatchObject({ seed: 202, age: 'old' });
		expect(tree[2]).toMatchObject({ changes: [], finds: [], look: { seed: 303 } });
	});

	it('credits the slay to the heir who slew the troll, not to a later heir who broke its seal (#278)', () => {
		const save = threeGenerations();
		// Aldric slew the troll and died before the seal; Cael, who never met it, broke the seal (guardian/ records 'passed').
		save.guardians.troll = { met: [1], fought: 1, spared: 0, slain: 1, paid: 0, gifted: false, lastOutcome: 'slain', disposition: 'hostile' };
		save.seals['river-seal'] = { broken: true, generation: 3, heirName: 'Cael', outcome: 'passed' };
		const tree = familyTree(save, ROOMS);
		expect(tree[0]).toMatchObject({ name: 'Aldric', guardians: [{ guardianId: 'troll', area: 'river', outcome: 'slain' }] });
		expect(tree[2]).toMatchObject({ name: 'Cael', guardians: [{ guardianId: 'troll', outcome: 'passed' }], seals: [{ sealId: 'river-seal', area: 'river' }] });
	});

	it("lists each heir's relics still waiting and the coins a later heir picked up (#212)", () => {
		const save = threeGenerations();
		save.relics.push({ id: 'relic-1', roomId: 'pot-corridor', position: { x: 0, y: 0, z: 0 }, coins: 2, generation: 1, heirName: 'Aldric' });
		// Aldric's record says nothing was lost (loose coins at death in an older save), but the relic is there.
		let tree = familyTree(save, ROOMS);
		expect(tree[0]).toMatchObject({ waiting: [{ roomId: 'pot-corridor', coins: 2 }], recovered: [] });
		expect(tree[1]).toMatchObject({ waiting: [{ roomId: 'well-yard', coins: 18 }], recovered: [] });
		// Cael picks up Bren's pouch.
		save.relics = save.relics.filter((r) => r.id !== 'relic-2');
		save.history[1]!.recovered = [{ coins: 18, by: 'Cael' }];
		tree = familyTree(save, ROOMS);
		expect(tree[1]).toMatchObject({ waiting: [], recovered: [{ coins: 18, by: 'Cael' }] });
	});

	it('says how many coins were dropped even when some were picked up, so a relic lost to the cap still counts (#235)', () => {
		registerSettingsStrings();
		registerStrings({ 'room.well-yard': 'Well yard' });
		const heir = { ...familyTree(threeGenerations(), ROOMS)[1]!, coinsBanked: 0, coinsLost: 30, waiting: [{ roomId: 'well-yard', coins: 10 }], recovered: [{ coins: 12, by: 'Cael' }] };
		expect(coinLines(heir, ROOMS)).toEqual(['30 coins dropped where they fell', '10 coins still lie in the well yard', '12 coins picked up by Cael']);
		expect(coinLines({ ...heir, coinsLost: 0, waiting: [], recovered: [] }, ROOMS)).toEqual([]);
		// All of them still in one place: one line says both.
		expect(coinLines({ ...heir, coinsBanked: 5, coinsLost: 10, waiting: [{ roomId: 'well-yard', coins: 10 }], recovered: [] }, ROOMS)).toEqual(['5 coins banked', '10 coins still lie in the well yard']);
	});

	it('reads an M1 save, which has no changes or finds in its history', () => {
		const save = threeGenerations();
		save.history = save.history.map(({ look: _l, changes: _c, finds: _f, ...rest }) => rest);
		save.heir = { name: 'Cael', generation: 3 };
		const tree = familyTree(save, ROOMS);
		// Rooms remember the generation they changed in: heir N changed what moved in N + 1.
		expect(tree[0].changes.map((c) => [c.roomId, c.to])).toEqual([
			['pot-corridor', 'collapsed'],
			['market-street', 'opened-wall'],
		]);
		expect(tree[1].changes.map((c) => c.roomId)).toEqual(['well-yard']);
		expect(tree[1].finds).toEqual([{ itemId: 'ember-charm', source: 'chest', roomId: 'ember-hollow' }]);
		expect(tree.every((h) => h.look === null)).toBe(true);
	});

	it('keeps the whole letter each fallen heir left (#634), and reads an older save from the chest', () => {
		const save = threeGenerations();
		save.inheritedChest.note = { text: 'Bren, in full.', short: 'Bren.', author: 'Bren' };
		expect(familyTree(save, ROOMS).map((h) => h.letter)).toEqual([null, 'Bren, in full.', null]);
		save.history[0]!.letter = 'Aldric, in full.';
		save.history[1]!.letter = 'Bren, from the record.';
		expect(familyTree(save, ROOMS).map((h) => h.letter)).toEqual(['Aldric, in full.', 'Bren, from the record.', null]);
	});

	it('has just the first heir in a new kingdom, and no living heir between a death and the handoff', () => {
		const save = newKingdom('k', 1);
		expect(familyTree(save, ROOMS).map((h) => [h.name, h.fate])).toEqual([['Aldric', 'living']]);
		save.history.push({ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'village', coinsBanked: 0, coinsLost: 3 });
		expect(familyTree(save, ROOMS).map((h) => [h.name, h.fate])).toEqual([['Aldric', 'died']]);
	});
});

describe('an heir who came home (#589)', () => {
	it('is told by the fire, with the shield they made, and is not taken for the living heir', () => {
		registerSettingsStrings();
		const save = threeGenerations();
		const { generation, heir } = save;
		save.history.push({ generation, heirName: heir.name, cause: 'banked', roomId: null, coinsBanked: 320, coinsLost: 0, gift: { tier: 2, to: 'Wren' } });
		const last = familyTree(save, ROOMS).at(-1)!;
		expect(last).toMatchObject({ generation, name: heir.name, fate: 'banked', roomId: null, gift: { tier: 2, to: 'Wren' } });
		expect(t(`family.fate.${last.fate}`)).toBe('Came home, and grew old by the fire');
		expect(t(`family.gift.${last.gift!.tier}`, { heir: last.gift!.to })).toBe('Made a sound shield for Wren. Turns two heavy blows. Small bites slip past.');
		expect(familyTree(save, ROOMS)[0]!.gift).toBeNull();
	});
});

describe('layoutRooms', () => {
	it('keeps authored cells and places every other room once, on its own cell', () => {
		const layout = layoutRooms(ROOMS);
		expect(layout.size).toBe(Object.keys(ROOMS).length);
		for (const [id, def] of Object.entries(ROOMS)) if (def.map) expect(layout.get(id)).toEqual(def.map);
		const cells = [...layout.values()].map((c) => `${c.x},${c.y}`);
		expect(new Set(cells).size).toBe(cells.length);
	});

	it('steps through a door wall from a placed neighbour', () => {
		const base = { label: '', blocks: [], props: [], spawns: [] };
		const room = (id: string, doors: RoomDef['doors'], map?: { x: number; y: number }): RoomDef => ({
			id,
			name: id,
			area: 'village',
			size: { width: 10, depth: 10 },
			spawn: { x: 0, z: 0 },
			doors,
			states: { base },
			map,
		});
		const rooms = {
			a: room('a', [{ id: 'e', side: 'east', offset: 0, to: 'b', toDoor: 'w' }], { x: 0, y: 0 }),
			b: room('b', [{ id: 's', side: 'south', offset: 0, to: 'c', toDoor: 'n' }]),
			c: room('c', []),
		};
		const layout = layoutRooms(rooms);
		expect(layout.get('b')).toEqual({ x: 1, y: 0 });
		expect(layout.get('c')).toEqual({ x: 1, y: 1 });
	});
});

describe('mapRooms', () => {
	it('shows visited rooms only, with changed states, relics and the waiting stash', () => {
		const save = threeGenerations();
		const map = mapRooms(save, ROOMS, 'forest-edge');
		const ids = map.map((r) => r.roomId);
		expect(ids).toContain('pot-corridor');
		expect(ids).not.toContain('chapel');
		expect(ids).not.toContain('seal-stone');
		const corridor = map.find((r) => r.roomId === 'pot-corridor')!;
		expect(corridor).toMatchObject({ stateId: 'collapsed', tell: { kind: 'collapsed-floor' }, stateLabel: 'Floor collapsed across the middle', changedInGeneration: 2 });
		expect(map.find((r) => r.roomId === 'well-yard')).toMatchObject({ tell: { kind: 'flooded' }, relics: [{ coins: 18, heirName: 'Bren' }] });
		expect(map.find((r) => r.roomId === 'old-shrine')).toMatchObject({ stash: true, tell: null });
		expect(map.find((r) => r.roomId === 'forest-edge')).toMatchObject({ current: true });
		expect(map.find((r) => r.roomId === 'village')!.links.length).toBeGreaterThan(0);
	});

	it('shows the current room even before it has been saved as visited', () => {
		const map = mapRooms(newKingdom('k', 1), ROOMS, 'village');
		expect(map.map((r) => r.roomId)).toEqual(['village']);
		expect(map[0].links).toEqual([]);
	});
});

describe('two regions (#287)', () => {
	registerSettingsStrings();
	registerStrings(RIVER_NAMES);

	it('records each heir at each guardian: the stag from its M2 memory, the troll from its deeds', () => {
		const tree = familyTree(twoRegions(), ROOMS);
		expect(tree.map((h) => h.guardians.map((g) => `${g.guardianId}:${g.outcome}`))).toEqual([[], ['old-stag:spared'], ['troll:paid'], ['troll:passed'], []]);
		expect(tree.map((h) => h.seals.map((s) => s.area))).toEqual([[], ['forest'], [], ['river'], []]);
	});

	it('lists both guardians, the forest first, for an heir who dealt with both', () => {
		const save = twoRegions();
		// Cael met the troll, paid, and fell there; Della met both and fell before either was settled.
		save.guardians['old-stag']!.met.push(3, 4);
		save.guardians['old-stag']!.deeds = [{ generation: 3, heirName: 'Cael', outcome: 'passed' }];
		save.guardians.troll!.deeds!.pop();
		delete save.seals['river-seal'];
		save.guardians = { troll: save.guardians.troll!, 'old-stag': save.guardians['old-stag']! };
		const tree = familyTree(save, ROOMS);
		expect(tree[2]!.guardians).toEqual([
			{ guardianId: 'old-stag', area: 'forest', outcome: 'passed' },
			{ guardianId: 'troll', area: 'river', outcome: 'paid' },
		]);
		// No deed for Della at either, so she only faced them: the last outcome is someone else's.
		expect(tree[3]!.guardians).toEqual([
			{ guardianId: 'old-stag', area: 'forest', outcome: 'met' },
			{ guardianId: 'troll', area: 'river', outcome: 'met' },
		]);
		// Bren's spare predates the stag's deeds, so it still comes from the seal and the M2 memory.
		expect(tree[1]!.guardians).toEqual([{ guardianId: 'old-stag', area: 'forest', outcome: 'spared' }]);
	});

	it('has a line for every guardian outcome, and names the guardian by its region', () => {
		for (const outcome of Object.keys(GUARDIAN_LINES) as (keyof typeof GUARDIAN_LINES)[]) {
			for (const area of ['forest', 'river', 'castle', null] as const) {
				const line = guardianLine({ area, outcome });
				expect(line, `${outcome} ${area}`).not.toMatch(/family\.|\{/);
			}
		}
		expect(guardianLine({ area: 'river', outcome: 'paid' })).toBe("Paid the bridge troll's toll");
		expect(guardianLine({ area: 'river', outcome: 'spared' })).toBe('Spared the bridge troll');
		expect(guardianLine({ area: 'forest', outcome: 'passed' })).toBe('Passed the forest guardian');
		expect(guardianLine({ area: 'castle', outcome: 'slain' })).toBe('Slew the guardian');
		expect([sealLine({ area: 'forest' }), sealLine({ area: 'river' }), sealLine({ area: null })]).toEqual(['Broke the forest seal', 'Broke the river seal', 'Broke a seal']);
	});

	it("puts the river's turn on the card of the heir it followed", () => {
		const save = twoRegions();
		const tree = familyTree(save, ROOMS);
		expect(tree.map((h) => h.turns.length)).toEqual([0, 0, 0, 1, 0]);
		expect(turnLine(tree[3]!.turns[0]!, ROOMS)).toBe('After their time, the river rose over the willow gate, the reed shallows, the toll house and the old ford');
		expect(turnLine({ kind: 'silt', rooms: ['old-ford'] }, ROOMS)).toBe('After their time, the river sank and left silt in the old ford');
		// Unvisited rooms are never named (the map hides them too); with none visited the line names no room.
		save.rooms['old-ford']!.visited = false;
		save.regionEvents[0]!.rooms.push('heron-island');
		expect(turnLine(familyTree(save, ROOMS)[3]!.turns[0]!, ROOMS)).toBe('After their time, the river rose over the willow gate, the reed shallows and the toll house');
		for (const id of save.regionEvents[0]!.rooms) if (save.rooms[id]) save.rooms[id]!.visited = false;
		expect(familyTree(save, ROOMS)[3]!.turns).toEqual([{ kind: 'flood', rooms: [] }]);
		expect(turnLine({ kind: 'flood', rooms: [] }, ROOMS)).toBe('After their time, the river rose');
		expect(turnLine({ kind: 'silt', rooms: [] }, ROOMS)).toBe('After their time, the river sank and left silt behind');
		// An M2 save has no region events at all.
		delete (save as Partial<typeof save>).regionEvents;
		expect(familyTree(save, ROOMS)[3]!.turns).toEqual([]);
	});

	it('gives every river room its own map cell in the river band, north of the forest', () => {
		const layout = layoutRooms(ROOMS);
		const river = Object.values(ROOMS).filter((r) => r.area === 'river');
		expect(river).toHaveLength(15);
		for (const room of river) {
			expect(room.map, room.id).toBeDefined();
			expect(layout.get(room.id)).toEqual(room.map);
			expect(room.map!.y).toBeGreaterThanOrEqual(-14);
			expect(room.map!.y).toBeLessThanOrEqual(-10);
		}
	});

	it('bands the whole map by region without overlap, the river on top', () => {
		const layout = layoutRooms(ROOMS);
		const all = Object.values(ROOMS).map((r) => ({ area: r.area, cell: layout.get(r.id)! }));
		expect(mapBands(all)).toEqual([
			{ area: 'river', from: -14, to: -10 },
			{ area: 'forest', from: -9, to: -1 },
			{ area: 'village', from: 0, to: 3 },
		]);
		expect(mapBands([{ area: 'forest', cell: { x: 0, y: -1 } }])).toEqual([{ area: 'forest', from: -1, to: -1 }]);
		// Two regions sharing a row would overlap, so no bands at all.
		expect(mapBands([{ area: 'forest', cell: { x: 0, y: 0 } }, { area: 'village', cell: { x: 1, y: 0 } }])).toEqual([]);
	});

	it("shows every changed river state with its tell, and says which changes were the river's turn", () => {
		const save = twoRegions();
		const map = mapRooms(save, ROOMS, 'willow-gate');
		expect(map.filter((r) => r.area === 'river')).toHaveLength(12);
		expect(map.find((r) => r.roomId === 'toll-house')).toMatchObject({ area: 'river', tell: { kind: 'flooded' }, turn: 'flood', changedInGeneration: 5 });
		expect(map.find((r) => r.roomId === 'ruined-bridge')).toMatchObject({ tell: { kind: 'mended' }, turn: null });
		// Changed in the turn's generation, but by time, not by the river.
		expect(map.find((r) => r.roomId === 'river-seal')).toMatchObject({ tell: { kind: 'overgrown' }, turn: null });
		expect(describeRoom(map.find((r) => r.roomId === 'toll-house')!, ROOMS)).toBe('Toll house, the river. The river rose in generation 5: The ford has spilled over the road, with a deep cut by the east door. A way not yet taken leads west.');
		expect(describeRoom(map.find((r) => r.roomId === 'ruined-bridge')!, ROOMS)).toBe('Ruined bridge, the river. Changed in generation 4: The troll mended its bridge.');
		expect(describeRoom(map.find((r) => r.roomId === 'willow-gate')!, ROOMS)).toContain('You are here.');
		// The short screen's line leads with what is in the room, so a cut never lands on a coin count (#364).
		const weir = map.find((r) => r.roomId === 'weir')!;
		expect(describeRoom(weir, ROOMS)).toMatch(/^Weir, the river\. .+: .+\. Cael's lost pouch, 12 coins\. A way not yet taken leads south\.$/);
		expect(describeRoom(weir, ROOMS, true)).toMatch(/^Weir, the river\. Cael's lost pouch, 12 coins\. .+: .+\. A way not yet taken leads south\.$/);
		expect(describeRoom(weir, ROOMS, true).length).toBe(describeRoom(weir, ROOMS).length);
	});

	it('gives every changed river state a tell the map can draw', () => {
		for (const room of Object.values(ROOMS).filter((r) => r.area === 'river')) {
			for (const stateId of Object.keys(room.states)) {
				if (stateId === 'base') continue;
				const save = twoRegions();
				save.rooms[room.id] = { stateId, changedInGeneration: 5, visited: true, cleared: [], scuffs: [] };
				const cell = mapRooms(save, ROOMS, null).find((r) => r.roomId === room.id)!;
				expect(cell.tell?.kind, `${room.id}.${stateId}`).toBeTruthy();
				expect(cell.stateLabel, `${room.id}.${stateId}`).toBeTruthy();
			}
		}
	});
});

/** magic/'s item strings, read from its source: settings/ can't import magic/, and a new `.tree` line lands there. */
const ITEM_STRINGS = Object.fromEntries(
	[...readFileSync(new URL('../magic/index.ts', import.meta.url), 'utf8').matchAll(/'(item\.[\w-]+(?:\.tree)?)':\s*'((?:[^'\\]|\\.)*)'/g)].map(([, key, text]) => [key, text.replace(/\\'/g, "'")]),
);
const TREE_TEXT = Object.fromEntries(Object.entries(ITEM_STRINGS).flatMap(([key, text]) => (key.endsWith('.tree') ? [[key.slice(5, -5), text]] : [])));
/** A tree line as the card shows it: no closing full stop, like the card's other lines. */
const shown = (text: string) => text.replace(/\.$/, '');

describe('family-tree lines for items (#351)', () => {
	registerSettingsStrings();
	registerStrings(ITEM_STRINGS);
	const OTHER_WAYS = ['inherited-chest', 'chest', 'shrine', 'stash', 'relic', 'gift', null] as const;

	it('knows how every item with a .tree line is got, so no line is written and never shown', () => {
		expect(Object.keys(TREE_TEXT).length).toBeGreaterThanOrEqual(7);
		expect(Object.keys(TREE_LINES).sort()).toEqual(Object.keys(TREE_TEXT).sort());
	});

	it('only names ways the room data can give: the chest is in its room, the shrine is on the river', () => {
		for (const [itemId, when] of Object.entries(TREE_LINES)) {
			if (!when.roomId) continue;
			const room = ROOMS[when.roomId];
			expect(room, itemId).toBeDefined();
			const props = Object.values(room!.states).flatMap((state) => state.props);
			if (when.source === 'chest') expect(props.some((p) => p.kind === 'chest' || p.kind === 'hidden-chest'), itemId).toBe(true);
			if (when.source === 'shrine') expect([room!.area, props.some((p) => p.kind === 'shrine')], itemId).toEqual(['river', true]);
		}
	});

	it("shows an item's own line for the way it says, and \"Found the {item}\" for any other way", () => {
		for (const [itemId, when] of Object.entries(TREE_LINES)) {
			const found = `Found the ${ITEM_STRINGS[`item.${itemId}`]!.toLowerCase()}`;
			expect(findLine({ itemId, source: when.source, roomId: when.roomId ?? 'ruined-bridge' })).toBe(shown(TREE_TEXT[itemId]!));
			for (const source of OTHER_WAYS) if (source !== when.source) expect(findLine({ itemId, source, roomId: when.roomId ?? null }), `${itemId} from ${source}`).toBe(found);
			// The same way in another room: a line that names its room is false there.
			if (when.roomId) expect(findLine({ itemId, source: when.source, roomId: 'village' })).toBe(found);
		}
	});

	it('drops one closing full stop, so a tree line matches the lines around it, and keeps any other ending', () => {
		const find = { itemId: 'bridge-iron', source: 'gift', roomId: 'ruined-bridge' } as const;
		expect(TREE_TEXT['bridge-iron']).toMatch(/\.$/);
		expect(findLine(find)).toBe('Was given the bridge iron by the troll');
		registerStrings({ 'item.bridge-iron.tree': 'Was given the bridge iron by the troll...' });
		expect(findLine(find)).toBe('Was given the bridge iron by the troll..');
		registerStrings({ 'item.bridge-iron.tree': 'Was given the bridge iron by the troll?' });
		expect(findLine(find)).toBe('Was given the bridge iron by the troll?');
		registerStrings({ 'item.bridge-iron.tree': TREE_TEXT['bridge-iron']! });
	});

	it('keeps "Found the {item}" for the M2 items, which have no tree line', () => {
		registerStrings({ 'item.ember-charm': 'Ember charm', 'item.founders-gauntlets': "Founder's gauntlets" });
		expect(findLine({ itemId: 'ember-charm', source: 'chest', roomId: 'ember-hollow' })).toBe('Found the ember charm');
		expect(findLine({ itemId: 'founders-gauntlets', source: 'inherited-chest', roomId: 'village' })).toBe("Found the founder's gauntlets");
	});

	it('reads how each heir got each item from the save, history listing ids or not', () => {
		const lines = (save = riverFinds()) => familyTree(save, ROOMS).map((h) => h.finds.map(findLine));
		const expected = [
			["Found the founder's gauntlets"],
			['Found the ember charm'],
			['Was given a reed whistle on Heron island'],
			["Found a kingfisher feather in the fisher's hut", 'Found a lantern moth in the otter holt', 'Was given a skipping stone on Heron island'],
			["Was given the ferryman's coin once the ferry ran again", 'Was given the bridge iron by the troll', 'Was given a willow band on Heron island', 'Found the lantern moth'],
		];
		expect(lines()).toEqual(expected);
		const save = riverFinds();
		save.history = save.history.map(({ finds: _f, ...rest }) => rest);
		expect(lines(save)).toEqual(expected);
		// A history entry with no matching find in kingdom.finds can't say how: the generic line.
		const lost = riverFinds();
		lost.finds = lost.finds.filter((f) => f.itemId !== 'kingfisher-feather');
		expect(lines(lost)[3]![0]).toBe('Found the kingfisher feather');
	});
});
