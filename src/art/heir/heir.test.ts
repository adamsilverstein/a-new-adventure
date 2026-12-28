import type { HeirLook } from '@core/types';
import { type BufferAttribute, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyFor, bright, FAMILY, HAIR_APART, LOOK_PARAMS } from './body';
import { buildHeir } from './build';
import { CLIP_NAMES } from './clips';
import { atAge, lookFor } from './look';
import { BONES } from './rig';
import { OAR, oarTurn, stroke } from './stroke';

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

describe('the family likeness (#800)', () => {
	const near = (a: number, b: number) => Math.abs(a - b) <= 0.081;

	it('gives every heir the hair colour or the nose of the one before, and features of their own', () => {
		let [kept, own] = [0, 0];
		for (let seed = 1; seed <= 20; seed++) {
			for (let g = 2; g <= 8; g++) {
				const [parent, heir] = [lookFor(seed, g - 1, 'adult').params, lookFor(seed, g, 'adult').params];
				expect(near(parent.hairTone!, heir.hairTone!) || near(parent.nose!, heir.nose!), `seed ${seed}, heir ${g}`).toBe(true);
				for (const key of ['nose', 'hairTone', 'jaw', 'oval', 'brow', 'gaze'] as const) {
					if (near(parent[key]!, heir[key]!)) kept++;
					else own++;
				}
			}
		}
		expect(kept / (kept + own)).toBeGreaterThan(0.4);
		expect(own / (kept + own)).toBeGreaterThan(0.3);
	});

	it('makes no two of a family alike', () => {
		for (let seed = 1; seed <= 20; seed++) {
			const faces = Array.from({ length: 9 }, (_, i) => JSON.stringify(bodyFor(lookFor(seed, i + 1, 'adult')).face));
			expect(new Set(faces).size).toBe(9);
		}
	});

	it('gives no young or grown heir the hair of the last two of their age', () => {
		for (let seed = 1; seed <= 20; seed++) {
			for (const [first, age] of [[1, 'young'], [2, 'adult']] as const) {
				const hair = Array.from({ length: 8 }, (_, i) => bodyFor(lookFor(seed, first + i * 3, age)).hair);
				hair.forEach((style, i) => expect(hair.slice(Math.max(0, i - 2), i), `seed ${seed}, ${age}`).not.toContain(style));
			}
		}
	});

	it('gives no heir the tunic of the one before at the same age, nor hair as bright as their skin', () => {
		for (let seed = 1; seed <= 20; seed++) {
			for (const age of ['young', 'adult', 'old'] as const) {
				const colours = Array.from({ length: 12 }, (_, i) => bodyFor(lookFor(seed, i + 1, age)).colors);
				colours.forEach((c, i) => {
					expect(Math.abs(bright(c.hair) - bright(c.skin)), `seed ${seed}, ${age} ${i + 1}`).toBeGreaterThanOrEqual(HAIR_APART);
					expect(c.tunic).not.toBe(colours[i - 3]?.tunic);
				});
			}
		}
	});

	it('keeps an heir saved before it as they were', () => {
		const saved = { height: 0.3, build: 0.7, hairTone: 0.2, skinTone: 0.6, tunicShade: 0.4, hairStyle: 0.8, beard: 0.7 };
		const body = bodyFor({ seed: 4, age: 'adult', params: saved });
		expect(body).toMatchObject({ hair: 'crop', beard: 'full', face: { wide: 1, tall: 1, taper: 0.2, nose: 1, broad: 1, droop: 0, slant: 0, heavy: 1, eyes: 1, iris: FAMILY.eyes } });
		expect(body.legLen).toBeCloseTo(0.8 * (0.96 + 0.08 * 0.3), 6);
		expect(body.girth).toBeCloseTo(1.1 * (0.92 + 0.16 * 0.7), 6);
	});

	it('answers at once for a save with a broken generation', () => {
		expect(lookFor(1, 1e9, 'old').age).toBe('old');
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

	it('stays inside the triangle budget in every hair and beard style', () => {
		const styles = new Set<string>();
		const steps = [0, 0.1, 0.25, 0.35, 0.5, 0.6, 0.7, 0.9, 1];
		for (const age of ['young', 'adult', 'old'] as const) {
			for (const cut of [undefined, ...steps]) {
				for (const beard of steps) {
					const look: HeirLook = { seed: 3, age, params: { hairStyle: beard, beard, ...(cut !== undefined && { cut }) } };
					const { hair, beard: whiskers } = bodyFor(look);
					if (styles.has(`${age}/${hair}/${whiskers}`)) continue;
					styles.add(`${age}/${hair}/${whiskers}`);
					const heir = buildHeir(look);
					expect(heir.triangles, `${age} ${hair}/${whiskers}`).toBeGreaterThan(4000);
					expect(heir.triangles, `${age} ${hair}/${whiskers}`).toBeLessThan(8000);
					heir.dispose();
				}
			}
		}
		// Five heads of hair for the young, five by four beards for the grown, three by four for the old.
		expect(styles.size).toBe(5 + 20 + 12);
	});

	it('builds the same mesh from the same look', () => {
		const [a, b] = [buildHeir(lookFor(5, 2, 'young')), buildHeir(lookFor(5, 2, 'young'))];
		for (const name of ['position', 'color', 'skinWeight']) expect(a.mesh.geometry.getAttribute(name).array).toEqual(b.mesh.geometry.getAttribute(name).array);
	});

	it('shares every vertex out fully among its bones', () => {
		const heir = buildHeir(lookFor(5, 2, 'adult'));
		const w = heir.mesh.geometry.getAttribute('skinWeight');
		for (let i = 0; i < w.count; i++) {
			const shares = [w.getX(i), w.getY(i), w.getZ(i), w.getW(i)];
			expect(Math.min(...shares)).toBeGreaterThanOrEqual(0);
			expect(shares.reduce((sum, x) => sum + x, 0)).toBeCloseTo(1, 5);
		}
	});

	it('holds the oars all through a stroke, at every age, with no sword in hand', () => {
		for (const age of ['young', 'adult', 'old'] as const) {
			const heir = buildHeir(lookFor(5, 2, age));
			for (let u = 0; u < 1; u += 0.1) {
				heir.pose('row', u * heir.clips.row.duration);
				heir.group.updateMatrixWorld(true);
				const { sweep, droop } = oarTurn(stroke(u));
				const out = new Vector3(Math.cos(sweep) * Math.cos(droop), -Math.sin(droop), Math.sin(sweep) * Math.cos(droop));
				const grip = new Vector3(...OAR.at).addScaledVector(out, -OAR.hold);
				const hand = heir.rig.bones['Hand.L'].getWorldPosition(new Vector3()).multiplyScalar(1.15);
				expect(hand.distanceTo(grip), `${age} ${u.toFixed(1)}`).toBeLessThan(0.16);
			}
			const all = heir.mesh.geometry.getAttribute('position').count;
			const bare = heir.emptyHanded();
			expect(bare.index!.count).toBeLessThan(all);
			expect(bare.index!.count).toBeGreaterThan(all * 0.8);
			expect(heir.emptyHanded()).toBe(bare);
			heir.dispose();
		}
	});

	it('never tears: no edge stretches far in any clip', () => {
		for (const age of ['young', 'adult', 'old'] as const) {
			const heir = buildHeir(lookFor(5, 2, age));
			const pos = heir.mesh.geometry.getAttribute('position');
			const at = (i: number, posed: boolean) => {
				const v = new Vector3().fromBufferAttribute(pos, i);
				return posed ? heir.mesh.applyBoneTransform(i, v) : v;
			};
			let worst = 0;
			for (const clip of CLIP_NAMES) {
				for (const f of [0.25, 0.45, 0.7]) {
					heir.pose(clip, heir.clips[clip].duration * f);
					heir.group.updateMatrixWorld(true);
					for (let t = 0; t < pos.count; t += 3) {
						const rest = at(t, false).distanceTo(at(t + 1, false));
						worst = Math.max(worst, at(t, true).distanceTo(at(t + 1, true)) - rest);
					}
				}
			}
			// The cape flung out in a dash stretches most, about 0.11 m on the adult.
			expect(worst).toBeLessThan(0.13);
			heir.dispose();
		}
	});

	it('draws its faces from back to front, so the see-through ghost shows his front', () => {
		for (const age of ['young', 'adult', 'old'] as const) {
			const heir = buildHeir(lookFor(5, 2, age));
			const pos = heir.mesh.geometry.getAttribute('position');
			let last = -Infinity;
			let backwards = 0;
			for (let i = 0; i < pos.count; i += 3) {
				const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
				if (z < last - 1e-6) backwards++;
				last = z;
			}
			expect(backwards).toBe(0);
			heir.dispose();
		}
	});

	it('holds the sword in the fist, its point 0.76 m down the tilted blade', () => {
		const hand = BONES.findIndex(([name]) => name === 'Hand.R');
		for (const age of ['young', 'adult', 'old'] as const) {
			const heir = buildHeir(lookFor(5, 2, age));
			const { position, skinIndex, skinWeight } = heir.mesh.geometry.attributes;
			const toHand = heir.mesh.skeleton.boneInverses[hand]!;
			const tip = new Vector3();
			for (let i = 0; i < position!.count; i++) {
				if (skinIndex!.getX(i) !== hand || skinWeight!.getX(i) !== 1) continue;
				const v = new Vector3().fromBufferAttribute(position as BufferAttribute, i).applyMatrix4(toHand);
				if (v.y < tip.y) tip.copy(v);
			}
			expect(tip.x).toBeCloseTo(0, 2);
			expect(tip.y).toBeCloseTo(-0.756, 2);
			expect(tip.z).toBeCloseTo(0.271, 2);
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
		expect(own.customProgramCacheKey()).toMatch(/^ana-rim/);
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
