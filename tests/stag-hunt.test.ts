import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { clearOf, type Box } from '../src/systems/camera/clear';
import { FOE_SIZE } from '../src/core/foes';
import { frameDuel, holdHeir } from '../src/systems/camera/duel';
import { clampToRoom, groundHalfExtents, RIG, rigOffset } from '../src/systems/camera/framing';
import { buildArena } from '../src/systems/guardian/arena';
import { lurkFor } from '../src/systems/guardian/hunt';
import { SHOWS } from '../src/systems/guardian/hunt-view';
import { guardianGlade } from '../src/systems/world/rooms/forest/guardian-glade';

const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom });

/** The HUD as measured in a fight on two phones. */
const phone = (w: number, h: number, stick: Box, buttons: Box[], bands: Box[]) => {
	const menu = [box(12, 12, 59, 59), box(68, 12, 115, 59)];
	return { w, h, menu, buttons, stick, bands, over: [...menu, ...buttons, ...bands, stick, box(12, 66, 114, 98), box(131, 32, 240, 57), box(w - 93, 12, w - 12, 54)] };
};
const wide = phone(844, 390, box(18, 271, 119, 372), [box(674, 304, 736, 367), box(747, 293, 830, 377)], [box(274, 323, 575, 358), box(248, 365, 602, 380)]);
const small = phone(568, 320, box(14, 222, 98, 306), [box(426, 244, 480, 300), box(484, 236, 554, 306)], [box(152, 227, 421, 288), box(152, 295, 421, 310)]);
const desktop = { w: 1280, h: 720, menu: [], buttons: [], stick: null, bands: [box(432, 12, 848, 54)], over: [box(432, 12, 848, 54), box(12, 12, 115, 76), box(1187, 12, 1268, 54)] };

const arena = buildArena(guardianGlade, guardianGlade.states.base);

/** Where its eyes and its chest come to rest on the screen, once the camera has settled on the two of them. */
function places(s: typeof desktop | ReturnType<typeof phone>, heir: { x: number; z: number }, at: { x: number; z: number }): [number, number, number][] {
	const aspect = s.w / s.h;
	const clear = clearOf(s.w, s.h, s.bands, s.stick, s.buttons, s.menu);
	const view = frameDuel(clampToRoom(heir, guardianGlade.size, groundHalfExtents(RIG, aspect)), heir, { ...at, ...FOE_SIZE['old-stag']! }, RIG, aspect, clear);
	const focus = holdHeir(view, heir, view.distance, RIG, aspect, clear, 1);
	const o = rigOffset({ ...RIG, distance: view.distance });
	const camera = new PerspectiveCamera(RIG.fovDeg, aspect, 0.1, 100);
	camera.position.set(focus.x + o.x, o.y, focus.z + o.z);
	camera.lookAt(focus.x, 0, focus.z);
	camera.updateMatrixWorld();
	const d = Math.hypot(heir.x - at.x, heir.z - at.z);
	return SHOWS.map(({ ahead, y, room }) => {
		const p = new Vector3(at.x + ((heir.x - at.x) / d) * ahead, y, at.z + ((heir.z - at.z) / d) * ahead).project(camera);
		return [((p.x + 1) / 2) * s.w, ((1 - p.y) / 2) * s.h, room];
	});
}
const clearOfHud = (s: { w: number; h: number; over: Box[] }, at: [number, number, number][]) =>
	at.every(([x, y, room]) => x > room && x < s.w - room && y > room && y < s.h - room && !s.over.some((b) => x > b.left - room && x < b.right + room && y > b.top - room && y < b.bottom + room));

describe('the Old Stag in the trees, on the screen (#636)', () => {
	it.each([['a desktop', desktop, 0.05], ['844x390', wide, 0.25], ['568x320', small, 0.7]])('shows its eyes and its chest, clear of the HUD, on %s, wherever the heir stands', (_name, s, often) => {
		let moves = 0;
		let charges = 0;
		const covered: string[] = [];
		for (let x = -6; x <= 6; x += 1.5)
			for (let z = -6; z <= 7.5; z += 1.5) {
				if (Math.hypot(x, z) > 7 && x !== 0) continue;
				const heir = { x, z };
				let last: { x: number; z: number } | null = null;
				for (const charge of [1, 2]) {
					// As the hunt does: up to two others when it is covered.
					const tried: { x: number; z: number }[] = [];
					let at = lurkFor(heir, last ? heir : { x: 0, z: 0 }, last, arena, 1.1);
					while (tried.length < 2 && !clearOfHud(s, places(s, heir, at))) {
						tried.push(at);
						at = lurkFor(heir, at, last, arena, 1.1, tried);
					}
					charges++;
					moves += tried.length;
					if (!clearOfHud(s, places(s, heir, at))) covered.push(`charge ${charge}, heir ${x},${z}`);
					last = at;
				}
			}
		expect(covered).toEqual([]);
		// Each move costs over a second; the smallest phone has the least room.
		expect(moves / charges).toBeLessThan(often);
	});
});
