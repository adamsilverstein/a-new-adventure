import { expect, test } from '@playwright/test';
import { bootGame } from './game';

test('the village boots under the art library lights', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'art-lights');
	const scene = await page.evaluate(() => {
		const ctx = window.__game!.ctx as { scene: { userData: Record<string, unknown>; getObjectByName(n: string): { type: string } | undefined } };
		const type = (n: string) => ctx.scene.getObjectByName(n)?.type ?? null;
		return { area: ctx.scene.userData.lighting, sun: type('sun'), sky: type('sky') };
	});
	expect(scene).toEqual({ area: 'village', sun: 'DirectionalLight', sky: 'HemisphereLight' });
	expect(errors).toEqual([]);
});

test('forest rooms switch to the forest light and back', async ({ page }) => {
	await bootGame(page, 'art-forest-light');
	const lighting = () => page.evaluate(() => (window.__game!.ctx as { scene: { userData: { lighting?: string } } }).scene.userData.lighting);
	await page.evaluate(() => window.__game!.do('enterRoom', 'forest-edge', 'south'));
	expect(await lighting()).toBe('forest');
	await page.evaluate(() => window.__game!.do('enterRoom', 'village', 'east'));
	expect(await lighting()).toBe('village');
});

test('a relic over a pit that opened later rests on a mound (QA P2)', async ({ page }) => {
	await bootGame(page, 'art-relic-mound');
	const mound = await page.evaluate(() => {
		const g = window.__game! as unknown as {
			ctx: { kingdom: { room(id: string): { stateId: string }; update(f: (s: { relics: unknown[] }) => void): void }; scene: { getObjectByName(n: string): unknown } };
			do(a: string, ...args: unknown[]): unknown;
		};
		g.ctx.kingdom.room('pot-corridor').stateId = 'collapsed';
		g.ctx.kingdom.update((s) => s.relics.push({ id: 'relic-test', roomId: 'pot-corridor', position: { x: 0, y: 0, z: 0 }, coins: 5, generation: 1, heirName: 'Test' }));
		g.do('enterRoom', 'pot-corridor', 'west');
		return g.ctx.scene.getObjectByName('relic-mound:relic-test') !== undefined;
	});
	expect(mound).toBe(true);
});
