import { Box3, type Mesh, PerspectiveCamera, type PlaneGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DOOR_TRIGGER_DEPTH } from './geometry';
import { EXIT_GLOW, applyExitPalette, buildBarredMarker, buildExitMarker, buildExitPin, createExitMaterials } from './exit-markers';

describe('exit markers', () => {
	it('glow warm, and go white under the colour-safe setting', () => {
		const mats = createExitMaterials();
		expect(mats.exitGlow.color.getHex()).toBe(EXIT_GLOW.warm);
		applyExitPalette(mats, true);
		for (const m of [mats.exitGlow, mats.exitSill, mats.exitArrow, mats.exitFlame, mats.exitPin]) expect(m.color.getHex()).toBe(0xffffff);
		expect(mats.exitStone.emissive.getHex()).toBe(0xffffff);
		applyExitPalette(mats, false);
		expect(mats.exitGlow.color.getHex()).toBe(EXIT_GLOW.warm);
	});

	it('use path stones outdoors and torches indoors, aimed at the threshold', () => {
		const mats = createExitMaterials();
		const outdoor = buildExitMarker(2, 'forest', mats, 7);
		const indoor = buildExitMarker(2, 'indoor', mats, 7);
		expect(outdoor.group.getObjectByName('exit-flame')).toBeUndefined();
		expect(indoor.group.getObjectByName('exit-flame')).toBeDefined();
		expect(outdoor.anchor.position.z).toBeGreaterThan(0);
	});

	it('cast no shadow from an indoor torch, a draw call each', () => {
		const casting: string[] = [];
		buildExitMarker(2, 'indoor', createExitMaterials(), 7).group.traverse((o) => o.castShadow && casting.push(o.name));
		expect(casting).toEqual([]);
	});

	it('leave the floor bare for a door tell, keeping the torches and the arrow anchor (#199)', () => {
		const mats = createExitMaterials();
		const floors = (g: { traverse(f: (o: { name: string }) => void): void }) => {
			let n = 0;
			g.traverse((o) => void (o.name === 'exit-floor' && n++));
			return n;
		};
		expect(floors(buildExitMarker(2, 'village', mats, 3).group)).toBe(3);
		const bare = buildExitMarker(2, 'village', mats, 3, false);
		expect(floors(bare.group)).toBe(0);
		expect(bare.anchor.parent).toBe(bare.group);
		const indoor = buildExitMarker(2, 'indoor', mats, 3, false);
		expect(floors(indoor.group)).toBe(0);
		expect(indoor.group.getObjectByName('exit-flame')).toBeDefined();
		expect(() => bare.animate(1)).not.toThrow();
	});

	it('light exactly the floor that takes the heir through, with chevrons pointing out (#208)', () => {
		const mats = createExitMaterials();
		const marker = buildExitMarker(2, 'village', mats, 5);
		const pool = marker.group.getObjectByProperty('material', mats.exitSill) as Mesh<PlaneGeometry>;
		const box = new Box3().setFromObject(pool);
		expect(box.min.x).toBeCloseTo(-1);
		expect(box.max.x).toBeCloseTo(1);
		expect(box.max.z).toBeCloseTo(DOOR_TRIGGER_DEPTH);
		// Every lit stone sits inside the trigger.
		marker.group.traverse((o) => {
			if (o.name !== 'exit-floor' || o === pool) return;
			const b = new Box3().setFromObject(o);
			expect(b.max.z).toBeLessThan(DOOR_TRIGGER_DEPTH);
			expect(Math.max(-b.min.x, b.max.x)).toBeLessThan(1);
		});
		// Chevrons stay on the threshold as they drift, and a door tell's bare floor keeps them.
		for (const t of [0, 0.4, 1.3, 2.7]) {
			marker.animate(t);
			marker.group.traverse((o) => {
				if (o.name === 'exit-arrow') expect(o.position.z).toBeLessThanOrEqual(DOOR_TRIGGER_DEPTH);
			});
		}
		let arrows = 0;
		buildExitMarker(2, 'village', mats, 5, false).group.traverse((o) => void (o.name === 'exit-arrow' && arrows++));
		expect(arrows).toBe(2);
	});

	it('mark a barred door with a cross on its threshold, with no light or chevrons (#209)', () => {
		const mats = createExitMaterials();
		const barred = buildBarredMarker(2, mats);
		const names: string[] = [];
		barred.traverse((o) => names.push(o.name));
		expect(names).not.toContain('exit-arrow');
		expect(names).not.toContain('exit-floor');
		const box = new Box3().setFromObject(barred);
		expect(box.max.z).toBeLessThanOrEqual(DOOR_TRIGGER_DEPTH + 1e-6);
		expect(Math.max(-box.min.x, box.max.x)).toBeLessThanOrEqual(1 + 1e-6);
		applyExitPalette(mats, true);
		expect(mats.exitBarred.color.getHex()).toBe(0xffffff);
		applyExitPalette(mats, false);
		expect(mats.exitBarred.color.getHex()).not.toBe(0xffffff);
	});

	it('pin only an exit that is out of frame, with no icon or caption', () => {
		const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 100);
		camera.position.set(0, 10, 8);
		camera.lookAt(0, 0, 0);
		camera.updateMatrixWorld();
		const mats = createExitMaterials();
		const target = new Vector3(0, 0.5, 0);
		const pin = buildExitPin(mats, () => target, { x: 0, z: 0 });
		expect(pin.aim(camera)).toBeNull();
		// Just inside the bottom edge too little of the threshold shows, so the arrow still comes up (#196 review).
		let z = 0;
		while (target.set(0, 0.5, z).clone().project(camera).y > -0.96) z += 0.01;
		expect(target.clone().project(camera).y).toBeGreaterThan(-1);
		expect(pin.aim(camera)).not.toBeNull();
		target.set(0, 0.5, 30);
		const at = pin.aim(camera)!;
		expect(at.y).toBeLessThan(0);
		pin.place(at, camera);
		expect(pin.group.visible).toBe(true);
		expect(pin.group.getObjectByProperty('type', 'Sprite')).toBeUndefined();
	});
});
