import { describe, expect, it } from 'vitest';
import { buildArena, clearProp } from './arena';
import { befriendBrain, createBrain, damageTaken, hitBrain, kneelBrain, stepBrain, type Brain, type BrainAction } from './brain';
import { FORMS } from './tuning';

const DT = 1 / 60;
const open = buildArena({ size: { width: 30, depth: 26 } }, { blocks: [] });

function run(b: Brain, seconds: number, heir: { x: number; z: number; r: number } | null, arena = open): BrainAction[] {
	const out: BrainAction[] = [];
	for (let i = 0; i < Math.round(seconds / DT); i++) out.push(...stepBrain(b, DT, heir, arena));
	return out;
}

describe('guardian brain', () => {
	it('waits through its intro, then telegraphs a charge before it hits', () => {
		const b = createBrain('old-stag', 0, 0);
		const heir = { x: 0, z: 9, r: 0.45 };
		expect(run(b, FORMS['old-stag'].intro - 0.1, heir)).toEqual([]);
		const actions = run(b, 3, heir);
		const tell = actions.findIndex((a) => a.type === 'telegraph');
		const hit = actions.findIndex((a) => a.type === 'attack');
		expect(tell).toBeGreaterThanOrEqual(0);
		expect(actions[tell]).toMatchObject({ attack: 'charge' });
		expect(hit).toBeGreaterThan(tell);
	});

	it('locks its aim before the charge, so a late side-step dodges it', () => {
		const b = createBrain('old-stag', 0, 0);
		const heir = { x: 0, z: 9, r: 0.45 };
		run(b, FORMS['old-stag'].intro + 1, heir);
		while (b.state !== 'charge-tell') run(b, DT, heir);
		// Track for most of the tell, then step aside in the last part.
		run(b, b.tellTotal * 0.6, heir);
		const aim = { x: b.aimX, z: b.aimZ };
		run(b, b.tellTotal * 0.3, { x: 4, z: 9, r: 0.45 });
		expect({ x: b.aimX, z: b.aimZ }).toEqual(aim);
	});

	it('opens with a charge even when the heir crowds it, then sweeps its antlers when close', () => {
		const b = createBrain('old-stag', 0, 0);
		const heir = { x: 0, z: 2, r: 0.45 };
		const first = run(b, FORMS['old-stag'].intro + 0.9, heir);
		expect(first.find((a) => a.type === 'telegraph')).toMatchObject({ attack: 'charge' });
		while (b.state !== 'circle') run(b, DT, heir);
		// Crowd it again wherever the charge left it.
		const close = { x: b.x, z: b.z + 2, r: 0.45 };
		const actions = run(b, 1.5, close);
		expect(actions.find((a) => a.type === 'telegraph')).toMatchObject({ attack: 'sweep' });
		expect(actions.find((a) => a.type === 'attack')).toMatchObject({ attack: 'sweep' });
	});

	it('answers a broken guard: bounds back, then charges, and can\'t be staggered until that charge is done', () => {
		const b = createBrain('old-stag', 0, 0);
		const heir = { x: 0, z: 2, r: 0.45 };
		b.state = 'circle';
		const hit = { direction: { x: 0, z: -1 }, knockback: 6, amount: FORMS['old-stag'].poise, heavy: false };
		expect(hitBrain(b, hit)).toBe(true);
		run(b, FORMS['old-stag'].stagger + 0.05, heir);
		expect(b.state).toBe('retreat');
		expect(hitBrain(b, hit)).toBe(false);
		const actions = run(b, FORMS['old-stag'].retreat.time, heir);
		expect(Math.hypot(b.x - heir.x, b.z - heir.z)).toBeGreaterThan(4);
		expect(actions.find((a) => a.type === 'telegraph')).toMatchObject({ attack: 'charge' });
		expect(hitBrain(b, hit)).toBe(false);
		expect(b.state).toBe('charge-tell');
	});

	it('takes full damage only in an opening; elsewhere a hit is a chip', () => {
		const b = createBrain('old-stag', 0, 0);
		b.state = 'circle';
		expect(damageTaken(b, 4)).toBe(FORMS['old-stag'].guard);
		b.state = 'dazed';
		expect(damageTaken(b, 4)).toBe(4);
		b.state = 'recover';
		expect(damageTaken(b, 4)).toBe(4);
	});

	it('is dazed when a charge ends against a tree', () => {
		const arena = buildArena({ size: { width: 30, depth: 26 } }, { blocks: [{ kind: 'tree', x: 0, z: 4, w: 1.4, d: 1.4 }] });
		const b = createBrain('old-stag', 0, 0);
		b.state = 'charge';
		b.timer = 1;
		b.aimX = 0;
		b.aimZ = 1;
		const actions = run(b, 0.5, null, arena);
		expect(actions.some((a) => a.type === 'crash')).toBe(true);
		expect(b.state).toBe('dazed');
	});

	it('is dazed by a bramble in the ring too, until it is smashed', () => {
		const state = { blocks: [], props: [{ id: 'b1', kind: 'bramble' as const, x: 0, z: 4 }] };
		const charge = (arena: ReturnType<typeof buildArena>) => {
			const b = createBrain('old-stag', 0, 0);
			Object.assign(b, { state: 'charge', timer: 0.5, aimX: 0, aimZ: 1 });
			run(b, 0.4, null, arena);
			return b.state;
		};
		expect(charge(buildArena({ size: { width: 30, depth: 26 } }, state))).toBe('dazed');
		const arena = buildArena({ size: { width: 30, depth: 26 } }, state);
		clearProp(arena, 'b1');
		expect(charge(arena)).not.toBe('dazed');
		expect(charge(buildArena({ size: { width: 30, depth: 26 } }, state, new Set(['b1'])))).not.toBe('dazed');
	});

	it('staggers out of a wind-up once its poise breaks, and dash strikes break it faster', () => {
		const b = createBrain('old-stag', 0, 0);
		b.state = 'charge-tell';
		b.timer = b.tellTotal = 0.9;
		const hit = { direction: { x: 1, z: 0 }, knockback: 6, amount: 1, heavy: false };
		for (let i = 0; i < FORMS['old-stag'].poise - 1; i++) expect(hitBrain(b, hit)).toBe(false);
		expect(hitBrain(b, hit)).toBe(true);
		expect(b.state).toBe('stagger');

		const c = createBrain('old-stag', 0, 0);
		c.state = 'charge-tell';
		const heavy = { ...hit, amount: FORMS['old-stag'].poise / 4, knockback: 12, heavy: true };
		expect(hitBrain(c, heavy)).toBe(false);
		expect(hitBrain(c, heavy)).toBe(true);
	});

	it('does not stagger mid-charge', () => {
		const b = createBrain('old-stag', 0, 0);
		b.state = 'charge';
		for (let i = 0; i < 10; i++) hitBrain(b, { direction: { x: 1, z: 0 }, knockback: 12, amount: 2, heavy: true });
		expect(b.state).toBe('charge');
	});

	it('stops attacking once it kneels', () => {
		const b = createBrain('old-stag', 0, 0);
		run(b, 2, { x: 0, z: 5, r: 0.45 });
		kneelBrain(b);
		expect(run(b, 5, { x: 0, z: 2, r: 0.45 })).toEqual([]);
		expect(b.kneelTime).toBeCloseTo(5, 1);
	});

	it('a friendly guardian walks aside and never attacks', () => {
		const b = createBrain('old-stag', 0, 0);
		befriendBrain(b, { x: -5, z: -3 });
		expect(run(b, 6, { x: 0, z: 1, r: 0.45 })).toEqual([]);
		expect(Math.hypot(b.x + 5, b.z + 3)).toBeLessThan(0.2);
	});

	it('the fawn tells faster and chains its charges', () => {
		expect(FORMS.fawn.charge.telegraph).toBeLessThan(FORMS['old-stag'].charge.telegraph);
		expect(FORMS.fawn.holdDistance).toBeGreaterThan(FORMS['old-stag'].holdDistance);
		const b = createBrain('fawn', 0, 0);
		const actions = run(b, FORMS.fawn.intro + 4, { x: 0, z: 10, r: 0.45 }, buildArena({ size: { width: 80, depth: 80 } }, { blocks: [] }));
		const tells = actions.filter((a) => a.type === 'telegraph' && a.attack === 'charge');
		expect(tells.length).toBeGreaterThanOrEqual(2);
	});
});
