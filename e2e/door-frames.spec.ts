import { expect, test } from '@playwright/test';
import { bootGame } from './game';

type Obj = {
	name: string;
	isMesh?: boolean;
	matrixWorld: { elements: number[] };
	geometry: { getAttribute(name: string): { array: ArrayLike<number> } };
	updateWorldMatrix(parents: boolean, children: boolean): void;
	traverse(fn: (o: Obj) => void): void;
};

/**
 * #435: a door frame flush with its wall shares a plane with it, and the two flicker as the camera
 * moves. Each frame must stand out from both faces of the wall it is set in, and into the opening.
 */
test('every village door frame stands proud of both faces of its wall', async ({ page }) => {
	await bootGame(page, 'door-frames', 'renderer=none&room=village');
	const frames = await page.evaluate(() => {
		const scene = (window.__game!.ctx as { scene: Obj }).scene;
		const out: { door: string; near: number; far: number; inner: number }[] = [];
		scene.traverse((door) => {
			if (!door.name.startsWith('door:')) return;
			door.updateWorldMatrix(true, true);
			const d = door.matrixWorld.elements;
			// Door-local axes in the world: x along the wall, z into the room.
			const ax = [d[0]!, d[2]!];
			const az = [d[8]!, d[10]!];
			let near = -Infinity;
			let far = Infinity;
			let inner = Infinity;
			door.traverse((o) => {
				if (!o.isMesh || o.name !== 'kit:door-frame:mesh') return;
				const m = o.matrixWorld.elements;
				const p = o.geometry.getAttribute('position').array;
				for (let i = 0; i < p.length; i += 3) {
					const wx = m[0]! * p[i]! + m[4]! * p[i + 1]! + m[8]! * p[i + 2]! + m[12]! - d[12]!;
					const wy = m[1]! * p[i]! + m[5]! * p[i + 1]! + m[9]! * p[i + 2]! + m[13]!;
					const wz = m[2]! * p[i]! + m[6]! * p[i + 1]! + m[10]! * p[i + 2]! + m[14]! - d[14]!;
					const z = wx * az[0]! + wz * az[1]!;
					const x = Math.abs(wx * ax[0]! + wz * ax[1]!);
					// The posts' bases. Their stone feet and the lintel are wider and deeper, and stood out from the wall before the fix.
					if (wy < 0.01 && x > 0.95 && x < 1.31) {
						near = Math.max(near, z);
						far = Math.min(far, z);
					}
					// The posts' tops: above their stone feet, and nearer the opening than the lintel's ends.
					if (wy > 0.5) inner = Math.min(inner, x);
				}
			});
			out.push({ door: door.name, near, far, inner });
		});
		return out;
	});
	expect(frames.length).toBeGreaterThan(1);
	for (const f of frames) {
		// The wall runs from 0 (its room face) to -0.5 (WALL_THICKNESS); the opening is 2 m wide.
		// Measured on the posts, the piece that sat flush with the room face.
		expect(f.near, `${f.door} room face`).toBeGreaterThan(0.02);
		expect(f.far, `${f.door} outer face`).toBeLessThan(-0.52);
		expect(f.inner, `${f.door} post`).toBeLessThan(1 - 0.02);
	}
});
