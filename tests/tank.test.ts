import { describe, expect, it } from 'vitest';
import { Rng } from '@core/rng';
import { TUNING } from '../src/systems/enemies/tuning';
import { ROOMS, SPAWN_CLEARANCE } from '../src/systems/world/rooms';
import { fight, wokenBySpell, type FightPlan, type FightResult } from './fight';

type Style = Pick<FightPlan, 'feet' | 'swingEvery' | 'dodgeAfter' | 'strike' | 'strikeAfter' | 'waits'>;

const FAMILIES = {
	'a fresh family': {},
	'the ancestor\'s blade': { 'ancestor-blade': 1 },
	'every fighting item': { 'ancestor-blade': 1, 'founders-gauntlets': 1, 'bridge-iron': 1, 'kingfisher-feather': 1 },
};
const families = Object.entries(FAMILIES) as [string, Record<string, number>][];

/** The tank anywhere round the heir, 3.5 to 6.5 m off: near enough to wake. */
function around(r: Rng): FightPlan['foes'][number] {
	const a = r.next() * Math.PI * 2;
	const d = 3.5 + r.next() * 3;
	return { kind: 'tank', x: Math.cos(a) * d, z: Math.sin(a) * d };
}

/** 48 fights, no two alike: where the tank is, the first press, and every dodge and strike up to 0.15 s early or late. */
function fights(style: Style, items: Record<string, number>, foes: (r: Rng) => FightPlan['foes'] = (r) => [around(r)]): FightResult[] {
	return Array.from({ length: 48 }, (_, n) => {
		const r = new Rng(n + 1);
		const plan = { ...style, wobble: 0.15, items, room: 'bridge-foot', seed: n + 1, firstPress: r.next(), foes: foes(r) };
		const out = fight(plan, 60);
		expect(out.kills).toBe(plan.foes.length);
		return out;
	});
}
const mean = (rs: FightResult[], of: (r: FightResult) => number) => rs.reduce((a, r) => a + of(r), 0) / rs.length;
const hearts = (rs: FightResult[]) => mean(rs, (r) => r.hearts);

/**
 * What set the tank's numbers (#570). An heir has three hearts. The heir here can't die, so a fight
 * that cost three or more is one they would have lost.
 */
describe('a tank', () => {
	it.each(families)('beats an heir who only mashes: %s', (_name, items) => {
		// Two of the claw's hits, for a family that has found everything (#611).
		const least = Object.keys(items).length > 1 ? 2 : 3;
		for (const feet of ['stand', 'chase'] as const) for (const r of fights({ feet, swingEvery: 0, dodgeAfter: null }, items)) expect(r.hearts, feet).toBeGreaterThanOrEqual(least);
	});

	it.each(families)('lands a slam on one who mashes dash strikes too, but not enough to end it: %s', (_name, items) => {
		const rs = fights({ feet: 'chase', swingEvery: 0, dodgeAfter: null, strike: 'mash' }, items);
		expect(hearts(rs)).toBeGreaterThan(0.5);
		for (const r of rs) expect(r.hearts).toBeLessThan(3);
	});

	it.each(families)('costs nothing to one who dodges the slam, waits for the claw and strikes: %s', (_name, items) => {
		const rs = fights({ feet: 'chase', swingEvery: 0.15, dodgeAfter: 0.45, strike: 'timed', strikeAfter: 0.3, waits: true }, items);
		expect(hearts(rs)).toBe(0);
		// Never over in one opening: every heir sees it take its boat back and answer.
		for (const r of rs) expect(r.breaks).toBeGreaterThanOrEqual(2);
		expect(mean(rs, (r) => r.seconds)).toBeGreaterThan(3);
		expect(mean(rs, (r) => r.seconds)).toBeLessThan(10);
	});

	it.each(families)('forgives one who dodges but walks back in under the claw: %s', (_name, items) => {
		expect(hearts(fights({ feet: 'chase', swingEvery: 0.15, dodgeAfter: 0.45, strike: 'timed', strikeAfter: 0.3 }, items))).toBeLessThan(2);
	});

	it('forgives one still learning it', () => {
		for (const [name, items] of families) expect(hearts(fights({ feet: 'chase', swingEvery: 0.35, dodgeAfter: 0.65, strike: 'timed', strikeAfter: 0.6 }, items)), name).toBeLessThan(3);
	});

	it('is still fair with a rusher beside it', () => {
		const beside = (r: Rng): FightPlan['foes'] => [around(r), { kind: 'rusher', x: 4, z: 3 }];
		const knows = fights({ feet: 'chase', swingEvery: 0.15, dodgeAfter: 0.45, strike: 'timed', strikeAfter: 0.3, waits: true }, {}, beside);
		const mashes = fights({ feet: 'chase', swingEvery: 0, dodgeAfter: null }, {}, beside);
		expect(hearts(knows)).toBeLessThan(2);
		expect(hearts(mashes)).toBeGreaterThanOrEqual(3);
	});

	it('says it has woken, once, when a spell reaches it asleep', () => {
		expect(wokenBySpell()).toEqual(['enemy:woke']);
	});

	it('sleeps through an heir coming in at any door: rooms keep it out of its own sight of them', () => {
		expect(SPAWN_CLEARANCE.tank).toBeGreaterThanOrEqual(TUNING.tank.aggro);
	});

	it('is fair at the old ford, with a caster on the same bank, coming from either door', () => {
		// The room's own spawns. The river is not here, and this heir never sidesteps a far bolt.
		const spawns = ROOMS['old-ford']!.states.base.spawns;
		for (const [from, heir] of Object.entries({ 'the north door': { x: 6, z: -7 }, 'the crossing': { x: -5, z: -3.4 } })) {
			const ford = (): FightPlan['foes'] => spawns.map((s) => ({ kind: s.kind as 'tank' | 'caster', x: s.x - heir.x, z: s.z - heir.z, ...(s.perch && { perch: true }) }));
			const knows = fights({ feet: 'chase', swingEvery: 0.15, dodgeAfter: 0.45, strike: 'timed', strikeAfter: 0.3, waits: true }, {}, ford);
			const slow = fights({ feet: 'chase', swingEvery: 0.35, dodgeAfter: 0.65, strike: 'timed', strikeAfter: 0.6 }, { 'ancestor-blade': 1 }, ford);
			expect(hearts(knows), from).toBeLessThan(0.5);
			expect(hearts(slow), from).toBeLessThan(3);
		}
	});

	it("leaves the old ford's crossing under fire in every state of the room", () => {
		for (const [id, state] of Object.entries(ROOMS['old-ford']!.states)) {
			const caster = state.spawns.find((s) => s.kind === 'caster')!;
			for (const z of [-3, 0.5, 4]) expect(Math.hypot(caster.x + 5, caster.z - z), `${id} at z ${z}`).toBeLessThan(TUNING.caster.aggro);
		}
	});

	it('wears down a fresh heir who dodges but never finds the dash strike', () => {
		const rs = fights({ feet: 'chase', swingEvery: 0, dodgeAfter: 0.45 }, {});
		expect(hearts(rs)).toBeGreaterThanOrEqual(3);
		expect(mean(rs, (r) => r.seconds)).toBeGreaterThan(12);
	});
});
