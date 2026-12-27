import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

// At half health the Old Stag charges out of the dark trees, twice (#636): its lit eyes and its strip are the warning,
// so they are measured against the real HUD on the screen.

type Vec = { x: number; y: number; z: number };
type Hook = GameHook & {
	guardian: { state: string; x: number; z: number; health: number; hunt: { charge: number; fixed: number } | null } | null;
	air: { dim: number };
	kingdom: { guardians: Record<string, { spared: number }> };
	ctx: {
		camera: { position: { clone(): { set(x: number, y: number, z: number): { project(c: object): Vec } } } };
		scene: { getObjectByName(name: string): { visible: boolean } | undefined };
		entities: { player: { teleport(to: Vec): void } };
	};
};
const HUD = '.hud-hearts, .hud-coins, .hud-tr, .hud-guardian, .hud-teach, .touch-menu-button, .touch-rest, .touch-button';

/** Into the glade with the heir at a place, and the stag driven into the trees. */
async function driveOff(page: Page, x: number, z: number): Promise<void> {
	await page.evaluate(([x, z]) => {
		const g = window.__game as Hook;
		g.do('enterRoom', 'guardian-glade');
		g.do('healPlayer', 3);
		g.ctx.entities.player.teleport({ x: x!, y: 0, z: z! });
		for (let i = 0; i < 200 && !g.guardian!.hunt; i++) g.do('hurtGuardian', 1);
	}, [x, z]);
	expect(await page.evaluate(() => (window.__game as Hook).guardian)).toMatchObject({ state: 'bound' });
}
const until = (page: Page, state: string) => page.waitForFunction((s) => (window.__game as Hook).guardian?.state === s, state, { polling: 'raf', timeout: 60_000 });

for (const [width, height] of [[1280, 720], [844, 390], [568, 320]] as const) {
	test.describe(`${width}x${height}`, () => {
		test.use({ viewport: { width, height }, hasTouch: width < 1000, isMobile: width < 1000 });
		test('its eyes and chest are clear of the HUD when it warns, and no arrow to a door is out', async ({ page }) => {
			test.setTimeout(180_000);
			await bootGame(page, `stag-hunt-${width}`, 'room=stag-approach&renderer=none');
			for (const [x, z] of [[0, 6], [-4, 2], [4, -3]] as const) {
				await driveOff(page, x, z);
				await until(page, 'lurk-tell');
				const seen = await page.evaluate((hud) => {
					const g = window.__game as Hook;
					const { x, z } = g.guardian!;
					const p = g.playerPosition!;
					const d = Math.hypot(p.x - x, p.z - z);
					// Its eyes and its chest: hunt-view.ts SHOWS.
					const points = [[1.4, 2.4], [0, 1.6]].map(([ahead, y]) => {
						const at = g.ctx.camera.position.clone().set(x + ((p.x - x) / d) * ahead!, y!, z + ((p.z - z) / d) * ahead!).project(g.ctx.camera);
						return [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight] as const;
					});
					const over = [...document.querySelectorAll(hud)].filter((el) => {
						const b = el.getBoundingClientRect();
						return b.width && points.some(([px, py]) => px > b.left - 8 && px < b.right + 8 && py > b.top - 8 && py < b.bottom + 8);
					});
					return { inside: points.every(([px, py]) => px > 0 && px < innerWidth && py > 0 && py < innerHeight), over: over.map((el) => el.className), far: d, arrows: ['north', 'south'].filter((id) => g.ctx.scene.getObjectByName(`exit-pin:${id}`)?.visible) };
				}, HUD);
				expect(seen, `heir ${x},${z}`).toMatchObject({ inside: true, over: [], arrows: [] });
				expect(seen.far).toBeGreaterThan(4.5);
			}
		});
	});
}

test('a pause holds the warning; both charges done, the light is back and it can still be spared', async ({ page }) => {
	test.setTimeout(180_000);
	await bootGame(page, 'stag-hunt-pause', 'room=stag-approach&renderer=none');
	await driveOff(page, 0, 4);
	await until(page, 'lurk-tell');
	await page.keyboard.press('Escape');
	await expect(page.locator('#menu-resume')).toBeVisible();
	const now = () => page.evaluate(() => ({ g: (window.__game as Hook).guardian, dim: (window.__game as Hook).air.dim }));
	const held = await now();
	expect(held.dim).toBeGreaterThan(0.5);
	await page.waitForTimeout(1500);
	expect(await now()).toEqual(held);
	await page.click('#menu-resume');
	await page.evaluate(() => {
		const g = window.__game as Hook;
		for (let i = 0; i < 1800 && g.guardian!.state !== 'kneel'; i++) {
			g.do('healPlayer', 3);
			g.ctx.entities.player.teleport({ x: 0, y: 0, z: 4 });
			if (g.guardian!.state === 'skid' && g.guardian!.hunt!.charge === 2) g.do('hurtGuardian', 100);
			g.step(1);
		}
		g.step(90);
	});
	expect(await now()).toMatchObject({ g: { state: 'kneel', hunt: null }, dim: 0 });
	await page.evaluate(() => window.__game!.do('enterRoom', 'stag-approach'));
	expect(await page.evaluate(() => (window.__game as Hook).kingdom.guardians['old-stag']!.spared)).toBe(1);
});
