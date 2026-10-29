import { expect, test } from '@playwright/test';
import { bootGame } from './game';

test('the village boots under the art library lights', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'art-lights');
	const scene = await page.evaluate(() => {
		const ctx = window.__game!.ctx as { scene: { userData: Record<string, unknown>; getObjectByName(n: string): { type: string } | undefined } };
		const type = (n: string) => ctx.scene.getObjectByName(n)?.type ?? null;
		return { area: ctx.scene.userData.lighting, sun: type('sun'), sky: type('sky'), back: type('back-light') };
	});
	expect(scene).toEqual({ area: 'village', sun: 'DirectionalLight', sky: 'HemisphereLight', back: 'DirectionalLight' });
	expect(errors).toEqual([]);
});
