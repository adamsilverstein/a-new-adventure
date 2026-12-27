import type { Grudge } from '@core/kingdom';
import { newKingdom } from '@core/kingdom';
import type { RoomStateId } from '@core/types';
import { describe, expect, it } from 'vitest';
import { ROOMS, canReach, settleGrudge, spawnsIn, thiefSpawn, wearerFor, type SpawnDef } from '../world/rooms';
import { grudgeAfter, killerId, thiefName, THIEF_NAMES, type Felling } from './grudge';

const save = (grudge?: Grudge) => ({ ...newKingdom('k', 7), ...(grudge && { grudge }) });
const felling = (over: Partial<Felling> = {}): Felling => ({ roomId: 'weir', area: 'river', sourceId: 'weir:r1', kind: 'rusher', ...over });
const held = (over: Partial<Grudge> = {}): Grudge => ({ name: 'Reedhorn', kind: 'rusher', roomId: 'weir', spawnId: 'r1', heirName: 'Aldric', generation: 1, relicId: 'relic-1', ...over });
const at = (id: string, kind: SpawnDef['kind'], more: Partial<SpawnDef> = {}): SpawnDef => ({ id, kind, x: 0, z: 0, ...more });

describe('who keeps a fallen heir\'s cape (#638)', () => {
	it('is the rusher that struck, or the caster whose bolt it was', () => {
		expect(grudgeAfter(save(), felling(), [])).toMatchObject({ kind: 'rusher', roomId: 'weir', spawnId: 'r1', heirName: 'Aldric', generation: 1, relicId: null });
		expect(grudgeAfter(save(), felling({ sourceId: 'weir:c2#14', kind: 'caster' }), [])).toMatchObject({ kind: 'caster', spawnId: 'c2' });
		expect(killerId('weir:danger-1#3')).toBe('weir:danger-1');
	});

	it.each([
		['a swarm', { kind: 'swarm' }],
		['a tank', { kind: 'tank' }],
		['a guardian', { kind: 'guardian' }],
		['a fall, or a caster dead before its bolt landed', { kind: undefined }],
		['the village', { area: 'village' as const }],
	])('is nobody after %s, and an older grudge stands', (_, over) => {
		expect(grudgeAfter(save(), felling(over), [])).toBeNull();
		expect(grudgeAfter(save(held()), felling(over), [])).toEqual(held());
	});

	it('is one at a time: a new killer takes over', () => {
		expect(grudgeAfter(save(held()), felling({ sourceId: 'weir:r2' }), ['Reedhorn'])).toMatchObject({ spawnId: 'r2', relicId: null });
		expect(grudgeAfter(save(held()), felling({ roomId: 'toll-house', sourceId: 'toll-house:r1' }), ['Reedhorn'])).toMatchObject({ roomId: 'toll-house' });
	});

	it('is an ambusher under an id no wave uses, also after another that stayed there (#715)', () => {
		const first = grudgeAfter(save(), felling({ sourceId: 'weir:danger-wave-2-1' }), [])!;
		expect(first.spawnId).toBe('danger-stayed');
		expect(grudgeAfter(save(), felling({ sourceId: 'weir:danger-wave-1-1', kind: 'weak-rusher' }), [])).toMatchObject({ kind: 'rusher', spawnId: 'danger-stayed' });
		// One that lives in the room stays nobody.
		expect(grudgeAfter(save(), felling({ kind: 'weak-rusher' }), [])).toBeNull();
		expect(grudgeAfter(save(first), felling({ sourceId: 'weir:danger-wave-1-1' }), [first.name])).toMatchObject({ spawnId: 'danger-stayed' });
		expect(grudgeAfter(save(first), felling({ sourceId: 'weir:danger-stayed' }), [first.name])).toBeNull();
	});

	it('gives everything up when it fells a second heir', () => {
		expect(grudgeAfter(save(held()), felling(), ['Reedhorn'])).toBeNull();
	});
});

describe('who wears it when the next heir comes', () => {
	const all = () => true;
	const grudge = held();

	it('is the same enemy where it still stands', () => {
		expect(thiefSpawn(grudge, [at('r0', 'rusher'), at('r1', 'rusher')], all)?.id).toBe('r1');
	});

	it('is another of its kind when it does not, one on the ground first', () => {
		expect(thiefSpawn(grudge, [at('s', 'swarm'), at('r5', 'rusher')], all)?.id).toBe('r5');
		expect(thiefSpawn(held({ kind: 'caster', spawnId: 'gone' }), [at('c1', 'caster', { perch: true }), at('c2', 'caster')], all)?.id).toBe('c2');
		// The same id on another kind is no kin of it.
		expect(thiefSpawn(grudge, [at('r1', 'caster'), at('r5', 'rusher')], all)?.id).toBe('r5');
	});

	it('is nobody where none of its kind is left', () => {
		expect(thiefSpawn(grudge, [], all)).toBeNull();
		expect(thiefSpawn(grudge, [at('c', 'caster'), at('s', 'swarm')], all)).toBeNull();
	});

	it('is one that can be walked up to, if there is one (#725)', () => {
		const spawns = [{ ...at('r1', 'rusher'), x: 9 }, at('r2', 'rusher')];
		expect(thiefSpawn(grudge, spawns, (s) => s.x < 5)?.id).toBe('r2');
		expect(thiefSpawn(grudge, spawns, () => false)?.id).toBe('r1');
	});

	it('is never out of reach for good: in every room where nobody can walk up to the killer, somebody they can has the cape (#725)', () => {
		const other = new Set<string>();
		let killers = 0;
		for (const room of Object.values(ROOMS)) for (const s of Object.keys(room.states) as RoomStateId[]) for (const danger of [0, 1, 2, 3]) {
			if (room.area === 'village') continue;
			const spawns = spawnsIn(room, s, danger, 7);
			for (const by of spawns) {
				const wearer = wearerFor(room, s, spawns, by.id);
				if (!wearer) continue;
				killers++;
				const where = `${room.id}/${s} ${danger} ${by.id}`;
				const next = grudgeAfter({ ...save(), seed: 7 }, felling({ roomId: room.id, area: room.area, sourceId: `${room.id}:${by.id}`, kind: by.kind, wearer }), [])!;
				expect(next, where).toMatchObject(wearer);
				expect(THIEF_NAMES[wearer.kind][room.area], where).toContain(next.name);
				if (wearer.kind !== by.kind) other.add(room.id);
				// Whatever the room turns into before the next heir comes.
				for (const then of Object.keys(room.states) as RoomStateId[]) {
					const held = settleGrudge(next, room, then, danger, 7, {}, true);
					const who = held && spawnsIn(room, then, danger, 7, { grudge: held, systems: {} }).find((w) => w.id === held.spawnId);
					expect(who && canReach(room, then)(who), `${where} in ${then}`).toBe(true);
				}
			}
		}
		expect(killers).toBeGreaterThan(0);
		expect([...other]).toContain('weir');
	});

	it('counts the enemies danger adds', () => {
		const more = Object.values(ROOMS).filter((r) => spawnsIn(r, 'base', 3, 7).length > spawnsIn(r, 'base', 0, 7).length);
		expect(more.length).toBeGreaterThan(0);
	});
});

describe('its name', () => {
	it('does not come back until every other has been used', () => {
		const used: string[] = [];
		for (let i = 0; i < 6; i++) used.push(thiefName('rusher', 'river', 7, used));
		expect(new Set(used).size).toBe(6);
		expect(new Set(used)).toEqual(new Set(THIEF_NAMES.rusher.river));
		for (let i = 0; i < 6; i++) used.push(thiefName('rusher', 'river', 7, used));
		expect(new Set(used.slice(6)).size).toBe(6);
	});
});
