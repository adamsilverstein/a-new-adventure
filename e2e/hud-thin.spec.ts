import type { Page } from '@playwright/test';
import { bootGame, expect, noPixels, test } from './game';

test.beforeEach(({ page }) => noPixels(page));

type Vec = { x: number; y: number; z: number };
type Hook = NonNullable<Window['__game']> & {
	emit(type: string, payload: unknown): void;
	foe: { x: number; z: number; winding: boolean };
	ctx: {
		run: { hearts: number; maxHearts: number; pouch: number };
		camera: { matrixWorldInverse: { elements: number[] }; projectionMatrix: { elements: number[] } };
		entities: { currentRoomId: string; damageables: { add(d: object): () => void }; player: { position: Vec } };
	};
};

const g = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

/** Stand the made-up enemy behind `selector`. */
const standBehind = (page: Page, selector: string) =>
	page.evaluate((selector) => {
		const h = window.__game as unknown as Hook;
		const box = document.querySelector(selector)!.getBoundingClientRect();
		const [V, P] = [h.ctx.camera.matrixWorldInverse.elements, h.ctx.camera.projectionMatrix.elements];
		const mul = (m: number[], v: number[]) => [0, 1, 2, 3].map((r) => m[r]! * v[0]! + m[r + 4]! * v[1]! + m[r + 8]! * v[2]! + m[r + 12]! * v[3]!);
		let best = Infinity;
		for (let x = -30; x <= 30; x += 0.25) {
			for (let z = -30; z <= 30; z += 0.25) {
				const c = mul(P, mul(V, [x, 0.8, z, 1]));
				if (c[3]! <= 0) continue;
				const far = Math.hypot(((c[0]! / c[3]! + 1) / 2) * innerWidth - (box.left + box.width / 2), ((1 - c[1]! / c[3]!) / 2) * innerHeight - (box.top + box.height / 2));
				if (far < best) {
					best = far;
					Object.assign(h.foe, { x, z });
				}
			}
		}
		return best;
	}, selector);

const setWinding = (page: Page, on: boolean) => page.evaluate((on) => void ((window.__game as unknown as Hook).foe.winding = on), on);

test('only the part of the HUD over an enemy winding up goes thin, and not while it is needed', async ({ page }) => {
	await bootGame(page, 'hud-thin');
	await g(page, (h) => {
		h.foe = { x: 0, z: 0, winding: false };
		h.ctx.entities.damageables.add({ id: 'test-foe', team: 'enemy', kind: 'enemy', subkind: 'rusher', roomId: h.ctx.entities.currentRoomId, radius: 0.4, maxHealth: 9, health: 9, position: () => ({ x: h.foe.x, y: 0.5, z: h.foe.z }), windingUp: () => h.foe.winding });
	});
	const hearts = page.locator('.hud-hearts');
	const coins = page.locator('.hud-coins');
	expect(await standBehind(page, '.hud-hearts')).toBeLessThan(12);
	await expect(hearts).toHaveCSS('opacity', '1');

	const before = await hearts.boundingBox();
	await setWinding(page, true);
	await expect(hearts).toHaveCSS('opacity', '0.34');
	await expect(page.locator('.hud-tr')).toHaveCSS('opacity', '1');
	expect(await hearts.boundingBox()).toEqual(before);

	await setWinding(page, false);
	await expect(hearts).toHaveCSS('opacity', '1');

	// A hit: solid for a second, then thin again.
	await setWinding(page, true);
	await expect(hearts).toHaveCSS('opacity', '0.34');
	await g(page, (h) => h.emit('player:damaged', { hearts: h.ctx.run.hearts, maxHearts: h.ctx.run.maxHearts, source: 'test' }));
	await expect(hearts).toHaveCSS('opacity', '1');
	await expect(hearts).toHaveCSS('opacity', '0.34');

	// The last heart is never thin.
	await g(page, (h) => void (h.ctx.run.hearts = 1));
	await expect(hearts).toHaveCSS('opacity', '1');
	await page.waitForTimeout(1500);
	await expect(hearts).toHaveCSS('opacity', '1');

	// The coins, but not while they count.
	await standBehind(page, '.hud-coins');
	await expect(coins).toHaveCSS('opacity', '0.34');
	await g(page, (h) => void (h.ctx.run.pouch += 5));
	await expect(coins).toHaveCSS('opacity', '1');
	await expect(coins).toHaveCSS('opacity', '0.34');
});

test('a real enemy says when it winds up', async ({ page }) => {
	await bootGame(page, 'hud-thin-foe');
	await g(page, (h) => void h.do('enterRoom', 'hunter-blind'));
	await expect
		.poll(() =>
			page.evaluate(() => {
				const h = window.__game as unknown as { ctx: { run: { hearts: number; maxHearts: number }; entities: { currentRoomId: string; damageables: { all(): { kind: string; roomId: string; position(): Vec; windingUp?(): boolean }[] }; player: { position: Vec; teleport(to: Vec): void } } } };
				const { currentRoomId, damageables, player } = h.ctx.entities;
				h.ctx.run.hearts = h.ctx.run.maxHearts;
				const foes = damageables.all().filter((d) => d.kind === 'enemy' && d.roomId === currentRoomId);
				if (foes.some((d) => d.windingUp?.())) return true;
				const near = foes[0]?.position();
				if (near && Math.hypot(near.x - player.position.x, near.z - player.position.z) > 7) player.teleport({ x: near.x + 4, y: 0, z: near.z + 3 });
				return false;
			}),
			{ timeout: 20000, intervals: [50] },
		)
		.toBe(true);
});
