import { bootGame, expect, test } from './game';

/**
 * #573: the light and air. CI draws without a GPU, where the game keeps the plain light, so the other
 * specs never compile these shaders there. This one forces them on, in a small window to keep it quick.
 */
test.use({ viewport: { width: 320, height: 180 } });

for (const room of ['village', 'ruined-bridge']) {
	test(`the painted light draws in ${room} at every quality step, without a shader error`, async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		page.on('console', (m) => {
			if (/THREE\.|WebGL|GL_INVALID|shader/i.test(m.text()) && ['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 600));
		});
		await bootGame(page, `air-${room}`, `air=1&room=${room}`);
		for (const level of [0, 2, 4, 5]) {
			await page.evaluate((l) => window.__game!.do('setQuality', l), level);
			// Two frames: one to compile, one drawn with everything in place.
			await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		}
		const drawn = await page.evaluate(() => {
			const { scene, renderer } = window.__game!.ctx as unknown as { scene: { getObjectByName(n: string): unknown }; renderer: { info: { render: { calls: number } }; getContext(): WebGLRenderingContext } };
			return { beyond: scene.getObjectByName('beyond') !== undefined, calls: renderer.info.render.calls, glError: renderer.getContext().getError() };
		});
		expect(errors).toEqual([]);
		expect(drawn).toMatchObject({ beyond: true, glError: 0 });
		expect(drawn.calls).toBeGreaterThan(10);
	});
}
