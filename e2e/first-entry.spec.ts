import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/**
 * Walking into a new region mustn't be the first thing to need a shader: building one holds the frame up. The
 * forest once rebuilt eleven the village already had, only because it has fog and the village had none.
 * Anything else that differs between rooms for the whole scene (lights, shadows, clipping) would do the same.
 */
type Program = { cacheKey: string; name: string };
type Hook = { riverKitLoaded: boolean; shadersWaiting: number; ctx: { renderer: { info: { programs: Program[] } } }; do(action: string, arg: unknown): void };

/** Enter a room, draw it for a while and list the shaders that took. */
const entering = (page: Page, room: string) =>
	page.evaluate(async (id) => {
		const g = window.__game as unknown as Hook;
		const programs = () => g.ctx.renderer.info.programs;
		const had = new Set(programs().map((p) => p.cacheKey));
		g.do('enterRoom', id);
		for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
		return programs().filter((p) => !had.has(p.cacheKey)).map((p) => `${p.name || 'unnamed'}: ${p.cacheKey.slice(-90)}`);
	}, room);

// The painted light needs a GPU, so CI has to ask for it; machines without one play in the plain light.
for (const [light, query] of [['plain', ''], ['painted', '&air=1']] as const) test(`the forest, the river and their enemies need no new shaders on the way in, in the ${light} light`, async ({ page }) => {
	// The renderer does all its work but the last step: no pixels are filled, which is what takes CI its time. Shaders are built the same.
	await page.addInitScript(() => {
		for (const draw of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced'] as const) WebGL2RenderingContext.prototype[draw] = () => {};
	});
	await bootGame(page, `first-entry-${light}`, `quality=0${query}`);
	await page.waitForFunction(() => {
		const g = window.__game as unknown as Hook;
		return g.riverKitLoaded && g.shadersWaiting === 0;
	});
	expect(await entering(page, 'forest-edge')).toEqual([]);
	expect(await entering(page, 'willow-gate')).toEqual([]);
	// The first caster, with its orb.
	expect(await entering(page, 'reed-shallows')).toEqual([]);
});
