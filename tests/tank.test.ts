import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/systems/enemies/tuning';
import { SPAWN_CLEARANCE } from '../src/systems/world/rooms';
import { fight, type FightPlan, type FightResult } from './fight';

type Style = Pick<FightPlan, 'feet' | 'swingEvery' | 'dodgeAfter' | 'strike' | 'strikeAfter' | 'waits'>;

const FAMILIES = {
	'a fresh family': {},
	'the ancestor\'s blade': { 'ancestor-blade': 1 },
	'every fighting item': { 'ancestor-blade': 1, 'founders-gauntlets': 1, 'bridge-iron': 1, 'kingfisher-feather': 1 },
};
const families = Object.entries(FAMILIES) as [string, Record<string, number>][];

/** One tank, met 24 times, the first press at 24 points over a second. */
function fights(style: Style, items: Record<string, number>, beside: FightPlan['foes'] = []): FightResult[] {
	return Array.from({ length: 24 }, (_, n) => {
		const r = fight({ ...style, items, room: 'bridge-foot', seed: n + 1, firstPress: n / 24, foes: [{ kind: 'tank', x: 5, z: 0.1 }, ...beside] }, 60);
		expect(r.kills).toBe(1 + beside.length);
		return r;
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
		for (const feet of ['stand', 'chase'] as const) for (const r of fights({ feet, swingEvery: 0, dodgeAfter: null }, items)) expect(r.hearts, feet).toBeGreaterThanOrEqual(3);
	});

	it.each(families)('lands a slam on one who mashes dash strikes too, but not enough to end it: %s', (_name, items) => {
		const rs = fights({ feet: 'chase', swingEvery: 0, dodgeAfter: null, strike: 'mash' }, items);
		expect(hearts(rs)).toBeGreaterThanOrEqual(1.25);
		expect(hearts(rs)).toBeLessThanOrEqual(1.5);
	});

	it.each(families)('costs nothing to one who dodges the slam and strikes after it: %s', (_name, items) => {
		const rs = fights({ feet: 'chase', swingEvery: 0.15, dodgeAfter: 0.45, strike: 'timed', strikeAfter: 0.3, waits: true }, items);
		expect(hearts(rs)).toBe(0);
		// Never over in one opening: every heir sees it take its boat back and answer.
		for (const r of rs) expect(r.breaks).toBeGreaterThanOrEqual(2);
		expect(mean(rs, (r) => r.seconds)).toBeGreaterThan(3);
		expect(mean(rs, (r) => r.seconds)).toBeLessThan(10);
	});

	it.each(families)('forgives one who dodges but walks back in under the claw: %s', (_name, items) => {
		expect(hearts(fights({ feet: 'chase', swingEvery: 0.15, dodgeAfter: 0.45, strike: 'timed', strikeAfter: 0.3 }, items))).toBeLessThan(3);
	});

	it('forgives one still learning it', () => {
		for (const [name, items] of families) expect(hearts(fights({ feet: 'chase', swingEvery: 0.35, dodgeAfter: 0.65, strike: 'timed', strikeAfter: 0.6 }, items)), name).toBeLessThan(3);
	});

	it('is still fair with a rusher beside it', () => {
		const beside: FightPlan['foes'] = [{ kind: 'rusher', x: 4, z: 3 }];
		const knows = fights({ feet: 'chase', swingEvery: 0.15, dodgeAfter: 0.45, strike: 'timed', strikeAfter: 0.3, waits: true }, {}, beside);
		const mashes = fights({ feet: 'chase', swingEvery: 0, dodgeAfter: null }, {}, beside);
		expect(hearts(knows)).toBeLessThan(2);
		expect(hearts(mashes)).toBeGreaterThanOrEqual(3);
	});

	it('sleeps through an heir coming in at any door: rooms keep it out of its own sight of them', () => {
		expect(SPAWN_CLEARANCE.tank).toBeGreaterThanOrEqual(TUNING.tank.aggro);
	});

	it('can still be worn down by an heir who dodges but never finds the dash strike', () => {
		const rs = fights({ feet: 'chase', swingEvery: 0, dodgeAfter: 0.45 }, {});
		expect(hearts(rs)).toBe(0);
		expect(mean(rs, (r) => r.seconds)).toBeGreaterThan(12);
	});
});
