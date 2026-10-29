import type { HeirLook } from '@core/types';
import { SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyFor, LOOK_PARAMS } from './body';
import { buildHeir } from './build';
import { CLIP_NAMES } from './clips';
import { atAge, lookFor } from './look';
import { BONES } from './rig';

describe('lookFor', () => {
	it('is deterministic per seed and generation', () => {
		expect(lookFor(42, 3, 'adult')).toEqual(lookFor(42, 3, 'adult'));
		expect(lookFor(42, 3, 'adult')).not.toEqual(lookFor(42, 4, 'adult'));
		expect(lookFor(42, 3, 'adult')).not.toEqual(lookFor(43, 3, 'adult'));
	});

	it('keeps the same face at every age', () => {
		const young = lookFor(7, 1, 'young');
		const old = lookFor(7, 1, 'old');
		expect(old.params).toEqual(young.params);
		expect(old.seed).toBe(young.seed);
		expect(old.age).toBe('old');
		expect(atAge(young, 'old')).toEqual(old);
	});

	it('fills every param in [0, 1]', () => {
		const { params } = lookFor(1, 1, 'young');
		for (const key of LOOK_PARAMS) {
			expect(params[key]).toBeGreaterThanOrEqual(0);
			expect(params[key]).toBeLessThanOrEqual(1);
		}
	});
});

describe('bodyFor', () => {
	it('defaults params an older save lacks', () => {
		const bare: HeirLook = { seed: 1, age: 'adult', params: {} };
		const body = bodyFor(bare);
		expect(Number.isFinite(body.legLen)).toBe(true);
		expect(body.hair).toBe('tied');
	});

	it('gives the young heir a bigger head, a shorter cape and a bouncier gait', () => {
		const young = bodyFor(lookFor(1, 1, 'young'));
		const adult = bodyFor(lookFor(1, 1, 'adult'));
		const old = bodyFor(lookFor(1, 1, 'old'));
		const headRatio = (b: typeof young) => b.headR / (b.legLen + b.torsoLen);
		expect(headRatio(young)).toBeGreaterThan(headRatio(adult) * 1.3);
		expect(young.cape).toBeLessThan(adult.cape);
		expect([young.gait, adult.gait, old.gait]).toEqual(['bouncy', 'steady', 'heavy']);
		expect(young.beard).toBe('none');
		expect(old.hair).toBe('ring');
	});
});

describe('buildHeir', () => {
	it('names every clip, on the shared rig, in one skinned mesh', () => {
		for (const age of ['young', 'adult', 'old'] as const) {
			const heir = buildHeir(lookFor(5, 2, age));
			expect(Object.keys(heir.clips).sort()).toEqual([...CLIP_NAMES].sort());
			expect(CLIP_NAMES).toEqual(expect.arrayContaining(['idle', 'walk', 'dash', 'attack', 'kneel']));
			for (const [name, clip] of Object.entries(heir.clips)) expect(clip.name).toBe(name);
			const meshes: SkinnedMesh[] = [];
			heir.group.traverse((o) => {
				if (o instanceof SkinnedMesh) meshes.push(o);
			});
			// One draw call per heir.
			expect(meshes).toHaveLength(1);
			expect(heir.mesh.skeleton.bones.map((b) => b.name)).toEqual(BONES.map(([n]) => n));
			expect(heir.triangles).toBeGreaterThan(4000);
			expect(heir.triangles).toBeLessThan(8000);
			heir.dispose();
		}
	});

	it('shares one material across every heir', () => {
		const a = buildHeir(lookFor(1, 1, 'young'));
		const b = buildHeir(lookFor(9, 4, 'old'));
		expect(a.mesh.material).toBe(b.mesh.material);
	});

	it('gives one heir its own rimmed material without touching the shared one', () => {
		const a = buildHeir(lookFor(1, 1, 'old'));
		const b = buildHeir(lookFor(2, 1, 'old'));
		const own = a.ownMaterial();
		own.opacity = 0.4;
		expect(a.mesh.material).toBe(own);
		expect(b.mesh.material).not.toBe(own);
		expect((b.mesh.material as typeof own).opacity).toBe(1);
		expect(own.customProgramCacheKey()).toBe('ana-rim');
		expect(a.ownMaterial()).toBe(own);
		a.dispose();
	});

	it('plays the slower walk for the old heir and the quicker one for the young', () => {
		const young = buildHeir(lookFor(1, 1, 'young'));
		const old = buildHeir(lookFor(1, 1, 'old'));
		expect(young.clips.walk.duration).toBeLessThan(old.clips.walk.duration);
		expect(young.height).toBeLessThan(old.height);
	});

	it('poses for stills', () => {
		const heir = buildHeir(lookFor(1, 1, 'adult'));
		const hipsY = heir.rig.bones.Hips.position.y;
		heir.pose('kneel', heir.clips.kneel.duration);
		expect(heir.rig.bones.Hips.position.y).toBeLessThan(hipsY - 0.3);
	});
});
