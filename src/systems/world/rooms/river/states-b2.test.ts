import { describe, expect, it } from 'vitest';
import { ROOMS, SPAWN_CLEARANCE } from '../index';
import { arrival, CHEST_REACH, dashesFrom, reaches } from './set-b-walk';

/** What batch B2's states (#276) are for, on top of the checks every set B state gets in set-b.test.ts. */

describe('river states B2: weir and otter-holt (#276)', () => {
	const weir = ROOMS['weir']!;
	const holt = ROOMS['otter-holt']!;

	it('weir: in every state, gaps keep the heir off both perches, a dash away from either door', () => {
		for (const stateId of Object.keys(weir.states)) {
			const perched = weir.states[stateId]!.spawns.filter((s) => s.perch);
			expect(perched.map((s) => s.id), stateId).toEqual(['pond-caster', 'islet-caster']);
			for (const door of ['south', 'west']) {
				for (const s of perched) {
					expect(reaches(weir, door, s, { breaking: true }, 1.5, stateId), `${stateId}: ${door} -> ${s.id}`).toBe(false);
					expect(reaches(weir, door, s, { breaking: true, dashing: true }, 1.5, stateId), `${stateId}: ${door} -> ${s.id} dashing`).toBe(true);
				}
			}
		}
	});

	it('weir/flooded: the overspill puts the pond caster one dash further off', () => {
		const pond = weir.states.base.spawns.find((s) => s.id === 'pond-caster')!;
		const base = dashesFrom(weir, 'base', 'south', pond, { breaking: true }, 1.5);
		expect(dashesFrom(weir, 'flooded', 'south', pond, { breaking: true }, 1.5)).toBe(base + 1);
	});

	it('weir: high water follows the collapse, and the fallen west post stays down', () => {
		const { flooded, collapsed } = weir.states;
		expect(flooded!.from).toEqual(['base', 'collapsed']);
		const ids = (stateId: string) => weir.states[stateId]!.blocks.map((b) => b.id);
		expect(ids('base')).toContain('weir-post-w');
		expect(ids('collapsed')).not.toContain('weir-post-w');
		expect(ids('flooded')).not.toContain('weir-post-w');
		// Nothing the collapse added outlasts the flood.
		const added = collapsed!.blocks.filter((b) => !ids('base').includes(b.id)).map((b) => b.id);
		expect(added).toEqual(expect.arrayContaining(['weir-boards', 'cairn']));
		for (const id of added) expect(ids('flooded'), id).not.toContain(id);
	});

	it('weir/collapsed: the jammed boards walk the landing over to the west bank', () => {
		expect(dashesFrom(weir, 'base', 'south', arrival(weir, 'west'), { breaking: true })).toBe(1);
		expect(dashesFrom(weir, 'collapsed', 'south', arrival(weir, 'west'), { breaking: true })).toBe(0);
		expect(weir.states.collapsed!.blocks.find((b) => b.id === 'weir-boards')?.kind).toBe('plank');
	});

	it('otter-holt: in every state, both hidden chests are only reached by breaking in', () => {
		for (const stateId of Object.keys(holt.states)) {
			for (const id of ['moth-chest', 'otter-chest']) {
				const chest = holt.states[stateId]!.props.find((p) => p.id === id)!;
				expect(chest.kind).toBe('hidden-chest');
				for (const door of ['east', 'west']) {
					expect(dashesFrom(holt, stateId, door, chest, {}, CHEST_REACH), `${stateId}: ${door} -> ${id}`).toBe(Infinity);
					expect(dashesFrom(holt, stateId, door, chest, { breaking: true }, CHEST_REACH), `${stateId}: ${door} -> ${id} breaking`).toBeLessThan(Infinity);
				}
			}
		}
	});

	it('otter-holt/flooded: the far side is two dashes, with the rusher penned on the islet and the keelback asleep off it', () => {
		expect(dashesFrom(holt, 'flooded', 'east', arrival(holt, 'west'), { breaking: true })).toBe(2);
		for (const s of holt.states.flooded!.spawns.filter((x) => x.kind !== 'tank')) {
			for (const door of ['east', 'west']) expect(reaches(holt, door, s, {}, 0.5, 'flooded'), `${door} -> ${s.id}`).toBe(false);
		}
		// Not on the islet (#570): it is 2.5 m wide and the slam's circle 3 m, so there'd be nowhere to stand.
		const tank = holt.states.flooded!.spawns.find((s) => s.kind === 'tank')!;
		expect(tank.x).toBeLessThan(-4.45);
		for (const door of ['east', 'west']) {
			const at = arrival(holt, door);
			expect(Math.hypot(at.x - tank.x, at.z - tank.z), door).toBeGreaterThanOrEqual(SPAWN_CLEARANCE.tank);
		}
	});

	it('otter-holt/cleared: with both walls down, the passage behind the bank crosses without a dash', () => {
		expect(dashesFrom(holt, 'cleared', 'east', arrival(holt, 'west'), {})).toBe(1);
		expect(dashesFrom(holt, 'cleared', 'east', arrival(holt, 'west'), { breaking: true })).toBe(0);
	});
});
