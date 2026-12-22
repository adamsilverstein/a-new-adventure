import { Box3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { CASTER_ORB, casterModel, critterModel, HIP, rusherModel } from './index';

const box = (g: BufferGeometry): Box3 => new Box3().setFromBufferAttribute(g.getAttribute('position') as never);
const tris = (g: BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
const MODELS = { rusher: () => rusherModel(), runt: () => rusherModel(true), caster: () => casterModel(), critter: () => critterModel() };

describe('creature models', () => {
	it.each(Object.entries(MODELS))('%s is built from many parts, within its budget', (name, make) => {
		const model = make();
		const legs: BufferGeometry[] = 'legs' in model ? (model.legs as BufferGeometry[]) : [];
		// A pack of critters shares a room, so each is held lower.
		const most = name === 'critter' ? 2000 : 5500;
		expect(tris(model.body)).toBeGreaterThan(500);
		expect([model.body, model.outline, ...legs].reduce((n, g) => n + tris(g), 0)).toBeLessThan(most);
	});

	it.each(Object.entries(MODELS))('%s is the same every time and has no broken vertices', (_name, make) => {
		const a = Array.from(make().body.getAttribute('position').array);
		expect(a.every(Number.isFinite)).toBe(true);
		expect(a).toEqual(Array.from(make().body.getAttribute('position').array));
	});

	it.each(Object.entries(MODELS))('%s has an outline standing outside its body at the sides', (_name, make) => {
		const { body, outline } = make();
		const b = box(body);
		const o = box(outline);
		// Small details (claws, mantle trim) may reach a little past it, so allow a centimetre or two.
		expect(o.max.x).toBeGreaterThan(b.max.x - 0.02);
		expect(o.min.x).toBeLessThan(b.min.x + 0.02);
		expect(o.max.y).toBeGreaterThan(b.max.y - 0.05);
	});

	it('keeps the rusher on its feet, facing +z by its horns and snout', () => {
		const { body, legs } = rusherModel();
		const b = box(body);
		expect(b.max.z).toBeGreaterThan(-b.min.z - 0.15);
		expect(b.max.y).toBeLessThan(1.6);
		for (const leg of legs) expect(HIP[1] + box(leg).min.y).toBeCloseTo(0, 1);
		// The runt's horns are buds.
		expect(box(rusherModel(true).body).max.y).toBeLessThanOrEqual(b.max.y);
	});

	it("holds the caster's hands round the orb", () => {
		const b = box(casterModel().body);
		expect(b.max.z).toBeGreaterThan(CASTER_ORB[2]);
		expect(b.min.y).toBeGreaterThanOrEqual(0);
	});
});
