import { describe, expect, it } from 'vitest';
import { WAVE } from '@art/kit/living/wave';
import { Box3, BoxGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, type Object3D, OneFactor, ShaderMaterial, ZeroFactor } from 'three';
import { BEATS } from './cinematic';
import { createSealView, STONE_LANDS_MS } from './seal-view';

function setup() {
	const geometry = new BoxGeometry(1.3, 3.4, 0.6, 2, 6, 1).translate(0, 1.7, 0);
	geometry.setAttribute('color', new Float32BufferAttribute(new Array(geometry.getAttribute('position').count * 3).fill(0.5), 3));
	const stone = new Mesh(geometry, new MeshBasicMaterial());
	const rune = new Group();
	const view = createSealView(undefined, { stone, rune, allows: () => true });
	const pieces = view.group.children.filter((c) => c.name === 'guardian:seal:piece');
	const at = (ms: number | null, still = false, frames = 1) => {
		for (let i = 0; i < frames; i++) view.animate(1 / 60, true, ms, undefined, still);
	};
	return { view, stone, rune, geometry, pieces, at };
}

const places = (pieces: Object3D[]) => pieces.map((p) => [...p.position.toArray(), ...p.quaternion.toArray()]);

describe('the seal breaking (#637)', () => {
	it('stands whole until the crack, then comes apart', () => {
		const { stone, rune, geometry, pieces, at } = setup();
		at(null, false, 8);
		expect(stone.geometry).toBe(geometry);
		expect(pieces.some((p) => p.visible)).toBe(false);
		at(BEATS.crack);
		expect(stone.geometry).not.toBe(geometry);
		expect(pieces.every((p) => p.visible)).toBe(true);
		expect(rune.visible).toBe(true);
		at(BEATS.light);
		expect(rune.visible).toBe(false);
	});

	it("leaves the picture's alpha alone, where art/look keeps what sun shafts pass over", () => {
		const lights: ShaderMaterial[] = [];
		setup().view.group.traverse((o) => void (o instanceof Mesh && o.material instanceof ShaderMaterial && lights.push(o.material)));
		expect(lights).toHaveLength(2);
		for (const m of lights) expect([m.blendSrcAlpha, m.blendDstAlpha]).toEqual([ZeroFactor, OneFactor]);
	});

	it('hangs its pieces in the air, then lays every one down', () => {
		const { pieces, at } = setup();
		at(3000);
		const hung = pieces.map((p) => p.position.y);
		at(STONE_LANDS_MS);
		pieces.forEach((p, i) => expect(p.position.y).toBeLessThan(hung[i]!));
		expect(Math.max(...pieces.map((p) => p.position.y))).toBeLessThan(1.4);
	});

	it('shows the same rubble to an heir who comes back later', () => {
		const first = setup();
		first.at(STONE_LANDS_MS, true);
		const later = setup();
		later.at(BEATS.end + 60_000, true);
		places(first.pieces).flat().forEach((v, i) => expect(places(later.pieces).flat()[i]).toBeCloseTo(v, 4));
	});

	it('hangs without moving when motion is reduced', () => {
		const { pieces, at } = setup();
		at(4000, true);
		const before = places(pieces);
		at(4000, true, 30);
		expect(places(pieces)).toEqual(before);
	});

	it('leans the grass away as the light passes over it, and lets go of it at the end or when the shot is skipped', () => {
		const { view, at } = setup();
		const grass = WAVE.grassWave.value.set(0, 0, 0, 0);
		view.group.position.set(1, 0, -2);
		at(BEATS.light - 100);
		expect(grass.w).toBe(0);
		at(BEATS.light + 500);
		expect(grass.toArray().slice(0, 3)).toEqual([1, -2, 2.6]);
		expect(grass.w).toBeGreaterThan(0.7);
		at(BEATS.light + 2000);
		expect(grass.z).toBeCloseTo(10.4);
		expect(grass.w).toBeLessThan(0.7);
		at(BEATS.light + 500);
		at(BEATS.end);
		expect(grass.w).toBe(0);
		// The view of a seal broken long ago leaves another's wave alone.
		grass.w = 0.5;
		at(BEATS.end);
		expect(grass.w).toBe(0.5);
		at(BEATS.light + 500, true);
		expect(grass.w).toBe(0.5);
	});

	it('hands the stone back whole', () => {
		const { view, stone, geometry, at } = setup();
		at(3000);
		view.dispose();
		expect(stone.geometry).toBe(geometry);
	});
});

describe('the light to the way on', () => {
	it("frames a door in the side wall, flat against it, once it gets there (#704)", () => {
		// A door in the west wall, 8 m off and 1 m south of the seal.
		const dx = -8;
		const dz = 1;
		const view = createSealView({ dx, dz, w: 2, h: 2.4, open: { facing: Math.PI / 2 - Math.atan2(dx, dz) } });
		const face = view.group.getObjectByName('guardian:seal-way:face')!;
		view.animate(1 / 60, true, null, { run: 0.5, glow: 1 });
		expect(face.visible).toBe(false);
		view.animate(1 / 60, true, null, { run: 1, glow: 1 });
		expect(face.visible).toBe(true);
		view.group.updateMatrixWorld(true);
		const bars = face.children.map((b) => new Box3().setFromObject(b));
		expect(bars).toHaveLength(3);
		const all = bars.reduce((a, b) => a.union(b), new Box3());
		expect(all.max.x - all.min.x).toBeLessThan(0.1);
		expect(all.min.x).toBeCloseTo(dx, 0);
		expect([all.min.z, all.max.z].map((z) => Math.round(z - dz))).toEqual([-1, 1]);
	});

	it('shines behind the bars of a shut gate, which stay dark in front of it (#835)', () => {
		const view = createSealView({ dx: 0, dz: -5.35, w: 3.6, h: 3.2 });
		view.animate(1 / 60, true, null, { run: 1, glow: 1 });
		view.group.updateMatrixWorld(true);
		const face = view.group.getObjectByName('guardian:seal-way:face')!;
		const shine = face.getObjectByName('guardian:seal-way:shine') as Mesh;
		const bars = face.children.filter((o): o is Mesh => o.name === 'guardian:seal-way:bar');
		expect(bars.length).toBeGreaterThan(8);
		const back = new Box3().setFromObject(shine).max.z;
		for (const bar of bars) {
			expect(new Box3().setFromObject(bar).max.z).toBeGreaterThan(back);
			const { color, opacity } = bar.material as MeshBasicMaterial;
			expect(Math.max(color.r, color.g, color.b)).toBeLessThan(0.02);
			expect(opacity).toBe(1);
		}
	});
});
