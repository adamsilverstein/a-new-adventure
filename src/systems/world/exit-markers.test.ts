import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { EXIT_GLOW, applyExitPalette, buildExitMarker, buildExitPin, createExitMaterials } from './exit-markers';

describe('exit markers', () => {
	it('glow warm, and go white under the colour-safe setting', () => {
		const mats = createExitMaterials();
		expect(mats.exitGlow.color.getHex()).toBe(EXIT_GLOW.warm);
		applyExitPalette(mats, true);
		for (const m of [mats.exitGlow, mats.exitFlame, mats.exitPin]) expect(m.color.getHex()).toBe(0xffffff);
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

	it('leave the floor bare for a door tell, keeping the torches and the arrow anchor (#199)', () => {
		const mats = createExitMaterials();
		const floors = (g: { traverse(f: (o: { name: string }) => void): void }) => {
			let n = 0;
			g.traverse((o) => void (o.name === 'exit-floor' && n++));
			return n;
		};
		expect(floors(buildExitMarker(2, 'village', mats, 3).group)).toBe(4);
		const bare = buildExitMarker(2, 'village', mats, 3, false);
		expect(floors(bare.group)).toBe(0);
		expect(bare.anchor.parent).toBe(bare.group);
		const indoor = buildExitMarker(2, 'indoor', mats, 3, false);
		expect(floors(indoor.group)).toBe(0);
		expect(indoor.group.getObjectByName('exit-flame')).toBeDefined();
		expect(() => bare.animate(1)).not.toThrow();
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
