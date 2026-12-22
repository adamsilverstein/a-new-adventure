import { readFileSync, readdirSync } from 'node:fs';
import { BoxGeometry, Mesh, type MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createTrollBody, loadTrollKit } from './troll-body';
import { hull } from '@art/creatures/shapes';
import { kitPose } from './troll-kit-body';

describe("the troll's body", () => {
	it('loads the river kit only lazily, so it stays out of the first load', () => {
		const dir = new URL('.', import.meta.url);
		const sources = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
		const statics = sources.filter((f) => /^import (?!type\b)[^;]*from '@art\/kit\/river/m.test(readFileSync(new URL(f, dir), 'utf8')));
		expect(statics).toEqual([]);
		const loader = readFileSync(new URL('troll-body.ts', dir), 'utf8');
		expect(loader).toContain("import('@art/kit/river/index')");
		// The code that poses the kit troll rides in with it; nothing else may import it.
		expect(loader).toContain("import('./troll-kit-body')");
		const importers = sources.filter((f) => /from '\.\/troll-kit-body'/.test(readFileSync(new URL(f, dir), 'utf8')));
		expect(importers).toEqual([]);
	});

	it('is the stand-in until the kit is in, then the kit troll: seven meshes, each with an outline hull', async () => {
		const before = createTrollBody();
		expect(before.kitBody).toBe(false);
		expect(before.root.name).toBe('guardian:troll:stand-in');
		before.dispose();
		await loadTrollKit();
		const body = createTrollBody();
		expect(body.kitBody).toBe(true);
		const names: string[] = [];
		body.root.traverse((o) => void names.push(o.name));
		expect(names.filter((n) => n.startsWith('kit:troll:'))).toHaveLength(7);
		expect(names.filter((n) => n === 'guardian:troll:outline')).toHaveLength(7);
		// The outline comes and goes whole, and a tint clears.
		const parts: Mesh[] = [];
		body.root.traverse((o) => void (o instanceof Mesh && parts.push(o)));
		const outlines = () => parts.filter((m) => m.name === 'guardian:troll:outline' && m.visible).length;
		body.outline(true);
		expect(outlines()).toBe(7);
		body.outline(false);
		expect(outlines()).toBe(0);
		const skin = parts.find((m) => m.name === 'kit:troll:torso')!.material as MeshStandardMaterial;
		body.tint(0xff2a1a, 0.5);
		expect(skin.emissive.getHex()).toBe(0xff2a1a);
		body.tint(0, 0);
		expect(skin.emissive.getHex()).toBe(0);
		// Every state poses without throwing, and the open hand ends up in front of it when it reaches.
		for (const state of ['guard', 'stalk', 'slam-tell', 'slam', 'stuck', 'lob-tell', 'lob-recover', 'sweep-tell', 'sweep', 'stagger', 'kneel', 'friendly', 'fallen'] as const) {
			body.pose({ realDt: 1 / 60, clock: 1, state, tell: 0.5, speed: 1, reach: 0 });
		}
		for (let i = 0; i < 120; i++) body.pose({ realDt: 1 / 60, clock: i / 60, state: 'friendly', tell: null, speed: 0, reach: 1 });
		body.root.updateWorldMatrix(true, true);
		const hand = body.hand(new Vector3());
		expect(hand.z).toBeGreaterThan(1);
		expect(hand.y).toBeGreaterThan(1);
		body.dispose();
	});

	it('holds a pose for every tell, reached early in the wind-up', () => {
		expect(kitPose('slam-tell', 0.1)).toMatchObject({ name: 'heave', t: 0.25 });
		expect(kitPose('slam-tell', 0.5)).toMatchObject({ name: 'heave', t: 1 });
		expect(kitPose('lob-tell', 1).name).toBe('lob');
		expect(kitPose('sweep-tell', 1).name).toBe('sweep');
		expect(kitPose('stuck', null).name).toBe('stuck');
		expect(kitPose('kneel', null).name).toBe('sit');
		expect(kitPose('fallen', null).name).toBe('fall');
		expect(kitPose('friendly', null).name).toBe('idle');
	});

	it('pushes an outline hull out evenly along welded normals', () => {
		const box = new BoxGeometry(1, 1, 1).toNonIndexed();
		const h = hull(box, 0.1);
		const p = h.getAttribute('position');
		// A cube's eight corners, each moved 0.1 m outwards (near enough along its diagonal).
		expect(p.count).toBe(8);
		for (let i = 0; i < p.count; i++) {
			const out = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) - Math.sqrt(0.75);
			expect(out).toBeGreaterThan(0.09);
			expect(out).toBeLessThanOrEqual(0.1 + 1e-6);
		}
	});
});
