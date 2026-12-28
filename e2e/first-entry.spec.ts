import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/**
 * Walking into a new region mustn't be the first thing to need a shader: building one holds the frame up. The
 * forest once rebuilt eleven the village already had, only because it has fog and the village had none.
 * Anything else that differs between rooms for the whole scene (lights, shadows, clipping) would do the same.
 */
type Program = { cacheKey: string; name: string };
type Hook = { currentRoom: string; world: { doors: { to: string }[] }; riverKitLoaded: boolean; shadersWaiting: number; ctx: { renderer: { info: { programs: Program[] } } }; do(action: string, arg?: unknown): void };

/** Walk into every room there is, from the village outwards, then into some again, and list the shaders each took. */
const everyRoom = (page: Page, again: string[]) =>
	page.evaluate(async (again) => {
		const g = window.__game as unknown as Hook;
		const programs = () => g.ctx.renderer.info.programs;
		const frame = () => new Promise(requestAnimationFrame);
		const ready = async () => {
			// None is built while an enemy is about.
			if (g.shadersWaiting) g.do('clearEnemies');
			while (g.shadersWaiting) await frame();
		};
		const built: string[] = [];
		const unsure: string[] = [];
		// Nobody falls on the way: a fallen heir isn't walking anywhere.
		g.do('setSettings', { damageTaken: 0 });
		const enter = async (id: string) => {
			await ready();
			const had = new Set(programs().map((p) => p.cacheKey));
			g.do('enterRoom', id);
			for (let i = 0; i < 12; i++) await frame();
			// A room that queues more for later can't be judged: those are built in it too.
			if (g.shadersWaiting) unsure.push(id);
			else for (const p of programs()) if (!had.has(p.cacheKey)) built.push(`${id}: ${p.name || 'unnamed'} ${p.cacheKey.slice(-90)}`);
		};
		const seen = new Set([g.currentRoom]);
		for (const id of seen) {
			if (id !== g.currentRoom) await enter(id);
			for (const door of g.world.doors) seen.add(door.to);
		}
		for (const id of again) await enter(id);
		return { rooms: seen.size, built, unsure };
	}, again);

// The painted light needs a GPU, so CI has to ask for it; machines without one play in the plain light.
for (const [light, query] of [['plain', ''], ['painted', '&air=1']] as const) test(`no room needs a new shader on the way in, in the ${light} light`, async ({ page }) => {
	// The renderer does all its work but the last step: no pixels are filled, which is what takes CI its time. Shaders are built the same.
	await page.addInitScript(() => {
		for (const draw of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced'] as const) WebGL2RenderingContext.prototype[draw] = () => {};
	});
	const broken: string[] = [];
	page.on('console', (m) => void (m.type() === 'error' && /WebGLProgram/.test(m.text()) && broken.push(m.text().slice(0, 600))));
	await bootGame(page, `first-entry-${light}`, `quality=0${query}`);
	await page.waitForFunction(() => {
		const g = window.__game as unknown as Hook;
		return g.riverKitLoaded && g.shadersWaiting === 0;
	});
	// The guardians' rooms and the seals build theirs afresh, and the river can run dry from the second visit to the willow gate (#588).
	const { rooms, built, unsure } = await everyRoom(page, ['guardian-glade', 'seal-stone', 'willow-gate', 'ruined-bridge', 'river-seal']);
	expect(rooms).toBeGreaterThan(30);
	expect(built).toEqual([]);
	expect(broken).toEqual([]);
	expect(unsure.length, unsure.join(', ')).toBeLessThan(2);
});
