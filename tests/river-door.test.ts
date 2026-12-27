import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { clampToRoom, groundHalfExtents, RIG, rigOffset } from '../src/systems/camera/framing';
import { sealStone } from '../src/systems/world/rooms/forest/seal-stone';

// The hearts, the coins and the menu buttons on a phone, as far as they reach from the top left corner.
const HUD = [
	{ right: 115, bottom: 98 },
	{ right: 240, bottom: 57 },
];
const door = sealStone.doors.find((d) => d.id === 'river')!;

describe('the way to the river on a phone (#704)', () => {
	it.each([[844, 390], [568, 320]])('is in the picture and clear of the hearts and coins at %ix%i, from the seal and from the door', (w, h) => {
		const aspect = w / h;
		for (const heir of [{ x: 0, z: -0.4 }, { x: -3, z: -1 }, { x: -6.5, z: -0.5 }]) {
			const focus = clampToRoom(heir, sealStone.size, groundHalfExtents(RIG, aspect));
			const o = rigOffset(RIG);
			const camera = new PerspectiveCamera(RIG.fovDeg, aspect, 0.1, 100);
			camera.position.set(focus.x + o.x, o.y, focus.z + o.z);
			camera.lookAt(focus.x, 0, focus.z);
			camera.updateMatrixWorld();
			// Its floor, and half way up its frame.
			for (const y of [0, 1.2]) {
				const p = new Vector3(-sealStone.size.width / 2, y, door.offset).project(camera);
				const x = ((p.x + 1) / 2) * w;
				const at = ((1 - p.y) / 2) * h;
				expect(x, `heir ${heir.x}`).toBeGreaterThan(0);
				expect(HUD.filter((b) => x < b.right + 4 && at < b.bottom + 4), `heir ${heir.x}: ${Math.round(x)},${Math.round(at)}`).toEqual([]);
			}
		}
	});

	it.each(Object.entries(sealStone.states))('has nothing in the way for an heir who walks straight to it from the seal, %s', (_id, state) => {
		const inWay = [...state!.blocks, ...state!.props.filter((p) => p.kind !== 'seal-stone').map((p) => ({ ...p, w: 1, d: 1 }))].filter(
			(b) => b.x - b.w / 2 < 0 && Math.abs(b.z - door.offset) < b.d / 2 + 0.8,
		);
		expect(inWay.map((b) => b.id)).toEqual([]);
	});
});
