import type { Page } from '@playwright/test';
import { bootGame, expect, test } from '../game';

/** The traveller's two big moments on a phone (#588): the picture and the words leave both people in sight. */
interface Hook {
	cinematic: string | null;
	camera: { cut: string[] };
	surprise: { here: { at: { x: number; z: number } } | null };
	hud: { bodies: { left: number; right: number; top: number; bottom: number }[]; teach: { held: boolean } };
	ctx: {
		kingdom: { update(fn: (s: { generation: number; systems: Record<string, unknown> }) => void): void };
		entities: { player: { teleport(p: object): void } };
	};
	do(action: string, ...args: unknown[]): unknown;
	press(action: string, down: boolean): void;
}

const standBy = (page: Page, dx: number, dz: number) =>
	page.evaluate(
		([x, z]) => {
			const g = window.__game as unknown as Hook;
			const { at } = g.surprise.here!;
			g.ctx.entities.player.teleport({ x: at.x + x!, y: 0, z: at.z + z! });
		},
		[dx, dz],
	);

test('a bush in front of the kneeling heir fades, and the thanks in the village cover nobody', async ({ page }) => {
	await bootGame(page, 'traveller-phone');
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.do('enterRoom', 'thorn-maze');
		g.do('clearEnemies');
		g.do('seatTraveller');
	});
	await standBy(page, 1, 1);
	await expect(page.locator('.hud-interact')).toContainText('Give 1 heart');
	await page.evaluate(() => (window.__game as unknown as Hook).press('interact', true));
	await expect.poll(() => page.evaluate(() => (window.__game as unknown as Hook).cinematic)).toBe('traveller:kneel');
	await page.evaluate(() => (window.__game as unknown as Hook).press('interact', false));
	await expect.poll(() => page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		return { cut: g.camera.cut.length > 0, held: g.hud.teach.held };
	})).toEqual({ cut: true, held: true });
	await expect.poll(() => page.evaluate(() => (window.__game as unknown as Hook).cinematic)).toBe(null);

	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.ctx.kingdom.update((s) => void s.generation++);
		g.do('enterRoom', 'village');
	});
	await standBy(page, 2, -0.6);
	const thanks = page.locator('.hud-bark', { hasText: 'stopped for me' });
	await expect(thanks).toBeVisible();
	const box = (await thanks.boundingBox())!;
	const heir = await page.evaluate(() => (window.__game as unknown as Hook).hud.bodies[0]!);
	const third = (heir.bottom - heir.top) / 3;
	expect(box.x < heir.right && heir.left < box.x + box.width && box.y < heir.bottom && heir.top + third < box.y + box.height, 'over the heir').toBe(false);
});
