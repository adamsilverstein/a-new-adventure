import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test } from './game';

// Saying the river is open (#334): the waystone's prompt, the forest seal's caption, and the village's pointer.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inGame = <T>(page: Page, fn: (g: any) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

/** A kingdom whose forest seal broke in an earlier build: break it in the save, then load again as a returning player does. */
async function oldSealSave(page: Page, kingdom: string, query = 'renderer=none'): Promise<void> {
	await bootGame(page, kingdom, 'renderer=none');
	await inGame(page, (g) => {
		g.ctx.kingdom.update((k: { seals: Record<string, object> }) => (k.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'Someone', outcome: 'spared' }));
		g.ctx.kingdom.save();
	});
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&${query}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
}

type Vec = { x: number; y: number; z: number };

/** Where a waystone stands, read from the scene so the spec follows the data. */
const stoneAt = (page: Page, id: string) =>
	page.evaluate((name) => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const p = (window.__game as any).ctx.scene.getObjectByName(`waystone:${name}`)?.position;
		return p ? ({ x: p.x, y: p.y, z: p.z } as Vec) : null;
	}, id);

/** Stand just south of a waystone and let the prompt settle. */
async function standBy(page: Page, id: string): Promise<void> {
	await page.evaluate((name) => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const g = window.__game as any;
		const p = g.ctx.scene.getObjectByName(`waystone:${name}`).position;
		g.ctx.entities.player.teleport({ x: p.x, y: 0, z: p.z + 1.2 });
		g.step(5);
	}, id);
}

const prompt = (page: Page) => inGame(page, (g) => g.hud.interact as string | null);
const firedCount = (page: Page, id: string) => inGame(page, (g) => g.story.fired).then((f) => (f as Record<string, { count: number }>)[id]?.count ?? 0);

/** A point in the room as the camera sees it: x and y from -1 to 1 across the screen. */
function onScreen(page: Page, at: Vec): Promise<{ x: number; y: number }> {
	return page.evaluate((p) => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const cam = (window.__game as any).ctx.camera;
		cam.updateMatrixWorld();
		const v = cam.matrixWorldInverse.elements as number[];
		const m = cam.projectionMatrix.elements as number[];
		const mul = (e: number[], [x, y, z, w]: number[]) => [0, 1, 2, 3].map((r) => e[r]! * x! + e[r + 4]! * y! + e[r + 8]! * z! + e[r + 12]! * w!);
		const c = mul(m, mul(v, [p.x, p.y, p.z, 1]));
		return { x: c[0]! / c[3]!, y: c[1]! / c[3]! };
	}, at);
}

test('each waystone says where it goes', async ({ page }) => {
	await oldSealSave(page, 'river-open-prompts');
	await standBy(page, 'village-square');
	expect(await prompt(page)).toContain('Travel to the seal');
	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => window.__game!.currentRoom === 'seal-stone');
	await standBy(page, 'seal-stone');
	expect(await prompt(page)).toContain('Travel to the village');
});

test('with the village stone lit, the bank keeps its own prompt and the stone keeps its own (#517)', async ({ page }) => {
	await oldSealSave(page, 'river-open-bank-and-stone');
	await inGame(page, (g) => {
		g.ctx.entities.player.teleport({ x: -5.4, y: 0, z: -2.2 });
		g.step(5);
	});
	expect(await prompt(page)).not.toContain('Travel');
	// Between the two, where the stone at its old spot (-3.8, -2.3) took the bank's prompt.
	await inGame(page, (g) => {
		g.ctx.entities.player.teleport({ x: -4.6, y: 0, z: -2.6 });
		g.step(5);
	});
	expect(await prompt(page)).toContain('Bank coins');
	await standBy(page, 'village-square');
	expect(await prompt(page)).toContain('Travel to the seal');
});

test('a save whose forest seal was already broken is pointed at the waystone once, at its next run start', async ({ page }) => {
	await oldSealSave(page, 'river-open-old-save');
	const line = 'The waystone by the doorstep is lit. It leads to the seal, and the river lies beyond.';
	await expect(page.locator('.hud-captions')).toContainText(line);
	expect(await firedCount(page, 'place.waystone')).toBe(1);
	// The run after that starts without it.
	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=river-open-old-save&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await inGame(page, (g) => g.step(30));
	expect(await firedCount(page, 'place.waystone')).toBe(1);
	await expect(page.locator('.hud-captions')).not.toContainText(line);
});

test('a kingdom whose forest seal still stands is told nothing about the river', async ({ page }) => {
	await bootGame(page, 'river-open-sealed', 'renderer=none');
	await inGame(page, (g) => g.step(30));
	expect(await firedCount(page, 'place.waystone')).toBe(0);
	await standBy(page, 'village-square');
	expect(await prompt(page)).toBeNull();
});

test('the lit village waystone is in view from the doorstep', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await oldSealSave(page, 'river-open-in-view', '');
	// Let the camera settle on the heir, who has not moved.
	await page.waitForTimeout(1500);
	const stone = (await stoneAt(page, 'village-square'))!;
	const foot = await onScreen(page, { x: stone.x, y: 0, z: stone.z });
	const rune = await onScreen(page, { x: stone.x, y: 1.35, z: stone.z });
	// The whole stone, clear of the frame's edge and of the controls hint along the bottom.
	for (const p of [foot, rune]) expect(Math.abs(p.x)).toBeLessThan(0.85);
	expect(foot.y).toBeGreaterThan(-0.8);
	expect(rune.y).toBeLessThan(0.85);
});

for (const [width, height] of [[1280, 720], [844, 390]] as const) {
	test(`the caption that points at the village waystone sits clear of it at ${width}x${height} (#517)`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await oldSealSave(page, `river-open-caption-${width}`);
		const caption = page.locator('.hud-captions .hud-bark');
		await expect(caption).toContainText('The waystone by the doorstep is lit.');
		// The caption is fixed to the screen, and the camera snaps to the heir when the room loads.
		const box = (await caption.boundingBox({ timeout: 2000 }))!;
		const stone = (await stoneAt(page, 'village-square'))!;
		// The stone's front corners at its foot, its lowest points on screen, in px.
		for (const dx of [-0.45, 0.45]) {
			const p = await onScreen(page, { x: stone.x + dx, y: 0, z: stone.z + 0.35 });
			const px = { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
			expect(px.y).toBeLessThan(box.y);
		}
	});
}

/** Break the forest seal the way guardian.spec does: bring the stag low, then press E at the seal. */
async function breakForestSeal(page: Page): Promise<void> {
	await inGame(page, (g) => {
		g.do('spawnGuardian', 'old-stag', 0, 0);
		for (let i = 0; i < 1200 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian;
			if (['recover', 'dazed', 'skid'].includes(state ?? '')) g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x: 5, y: 0, z: 0 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
		g.do('enterRoom', 'seal-stone');
		g.do('placeSeal', 'seal-stone', 0, -2);
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -0.6 });
	});
	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => window.__game!.events.includes('seal:broken'));
}

/** PR screenshots, only when asked: `PR_MEDIA=1 npx playwright test e2e/river-open.spec -g media`. `MEDIA_TAG=before` names a set shot on main. */
test('media: the village waystone, both prompts and the forest seal caption', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(240_000);
	const tag = process.env.MEDIA_TAG ?? 'after';
	const dir = 'docs/pr-media/334';
	await page.setViewportSize({ width: 1280, height: 720 });
	await oldSealSave(page, `river-open-media-${tag}`, '');
	await page.waitForTimeout(2500);
	await page.screenshot({ path: `${dir}/${tag}-village-spawn.png` });
	await standBy(page, 'village-square');
	await page.waitForTimeout(1200);
	await page.screenshot({ path: `${dir}/${tag}-prompt-village.png` });
	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => window.__game!.currentRoom === 'seal-stone');
	await standBy(page, 'seal-stone');
	await page.waitForTimeout(1200);
	await page.screenshot({ path: `${dir}/${tag}-prompt-seal-stone.png` });

	await bootGame(page, `river-open-media-seal-${tag}`, 'room=guardian-glade');
	await breakForestSeal(page);
	await page.waitForFunction(() => window.__game!.events.includes('cinematic:ended'), undefined, { timeout: 120_000 });
	await page.waitForTimeout(1500);
	await page.screenshot({ path: `${dir}/${tag}-forest-seal-caption.png` });
});
