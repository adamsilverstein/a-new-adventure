import type { Page } from '@playwright/test';
import { expect, gotoGame, test, type GameHook } from './game';

/** #726: a later life starts with one thing at a time, the ancestor's letter first, and never waits for anybody. */

type Hook = GameHook & {
	do(action: string, ...args: unknown[]): unknown;
	press(action: string, down?: boolean): void;
	currentRoom: string;
	hud: { note: string | null; doorstep: string | null };
	minimap: { visible: boolean };
	ctx: {
		run: { pouch: number };
		scene: { getObjectByName(name: string): { visible: boolean } | undefined };
		entities: { player: { controllable: boolean; teleport(p: object): void } };
	};
};

/** Into the second life, on the doorstep. */
async function secondLife(page: Page, kingdom: string): Promise<void> {
	await page.setViewportSize({ width: 844, height: 390 });
	await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=${kingdom}`);
	await page.waitForFunction(() => window.__game?.ready === true && (window.__game as unknown as Hook).ctx.entities.player?.controllable);
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.do('enterRoom', 'forest-edge');
		g.do('nextGeneration');
	});
	await page.waitForFunction(() => {
		const g = window.__game as unknown as Hook;
		return g.currentRoom === 'village' && g.ctx.entities.player.controllable && g.hud.doorstep !== null;
	});
}

const look = (page: Page) =>
	page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		const seen = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].some((e) => e.getClientRects().length > 0);
		return { stage: g.hud.doorstep, letter: g.hud.note !== null, line: seen('.hud-captions .hud-bark'), map: g.minimap.visible, prompt: seen('.hud-interact') };
	});

test('the letter comes alone, then the line about the place, then the map', async ({ page }) => {
	test.slow();
	await secondLife(page, 'doorstep-order');
	expect(await look(page)).toEqual({ stage: 'chest', letter: false, line: false, map: false, prompt: false });

	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.ctx.entities.player.teleport({ x: -10.4, y: 0, z: -2.6 });
	});
	await expect(page.locator('.hud-interact')).toBeVisible();
	await page.evaluate(() => (window.__game as unknown as Hook).press('interact'));
	await expect.poll(async () => (await look(page)).stage).toBe('letter');
	await page.evaluate(() => (window.__game as unknown as Hook).press('interact', false));
	// Beside the bank there is something to use: its key waits too, and the press works all the same.
	const banked = await page.evaluate(async () => {
		const g = window.__game as unknown as Hook;
		const frames = async (n: number) => {
			for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
		};
		g.ctx.run.pouch = 7;
		g.ctx.entities.player.teleport({ x: -5.4, y: 0, z: -2.6 });
		await frames(20);
		const prompt = document.querySelector('.hud-interact')!.getClientRects().length > 0;
		g.press('interact');
		for (let i = 0; i < 60 && g.ctx.run.pouch; i++) await frames(1);
		return { prompt, pouch: g.ctx.run.pouch, letter: g.hud.note !== null, words: document.body.innerText.includes('+7 banked') };
	});
	expect(banked).toEqual({ prompt: false, pouch: 0, letter: true, words: false });
	expect(await look(page)).toMatchObject({ letter: true, line: false, map: false });

	await expect.poll(async () => (await look(page)).stage, { timeout: 15_000 }).toBe('line');
	expect(await look(page)).toMatchObject({ letter: false, line: true, map: false });
	await expect.poll(async () => (await look(page)).map, { timeout: 15_000 }).toBe(true);
	expect(await look(page)).toMatchObject({ stage: null, letter: false, line: false });
});

test('talking to somebody takes the letter down, and the line about the place lets them finish', async ({ page }) => {
	test.slow();
	await secondLife(page, 'doorstep-talk');
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook & { emit(type: string, payload: unknown): void };
		g.emit('chest:opened', { chestId: 'inherited-chest', kind: 'inherited', roomId: 'village', position: { x: -11.6, y: 0, z: -3.5 } });
	});
	await expect.poll(async () => (await look(page)).stage).toBe('letter');
	const talking = await page.evaluate(async () => {
		const g = window.__game as unknown as Hook & { emit(type: string, payload: unknown): void };
		g.emit('bark:show', { id: 'elder.test', text: 'We rang the bell at dusk.', speaker: 'Old Maren', position: { x: -8, y: 2, z: -3 }, durationMs: 2000, channel: 'bark' });
		for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
		return { letter: g.hud.note, lines: document.querySelectorAll('.hud-captions .hud-bark').length };
	});
	expect(talking).toEqual({ letter: null, lines: 0 });
	await expect.poll(async () => (await look(page)).line, { timeout: 15_000 }).toBe(true);
	expect(await page.locator('.hud-bark[data-anchor="world"]').count()).toBe(0);
});

test('a line about the place that still waits is not lost on a reload (#801)', async ({ page }) => {
	test.slow();
	await secondLife(page, 'doorstep-reload');
	await page.evaluate(() => (window.__game as unknown as Hook).ctx.entities.player.teleport({ x: -10.4, y: 0, z: -2.6 }));
	await expect(page.locator('.hud-interact')).toBeVisible();
	await page.evaluate(() => (window.__game as unknown as Hook).press('interact'));
	await expect.poll(async () => (await look(page)).stage).toBe('letter');
	expect((await look(page)).line).toBe(false);

	await gotoGame(page, '/?seed=1&skipIntro=1&renderer=none&kingdom=doorstep-reload');
	await page.waitForFunction(() => window.__game?.ready === true && (window.__game as unknown as Hook).ctx.entities.player?.controllable);
	await expect(page.locator('.hud-captions .hud-bark')).toContainText(/\S/);
	// Said now, so it doesn't come again.
	await gotoGame(page, '/?seed=1&skipIntro=1&renderer=none&kingdom=doorstep-reload');
	await page.waitForFunction(() => window.__game?.ready === true && (window.__game as unknown as Hook).ctx.entities.player?.controllable);
	await page.waitForTimeout(1500);
	expect((await look(page)).line).toBe(false);
});

test('an heir who walks straight out hears nothing of it, and sees the chest they left once', async ({ page }) => {
	test.slow();
	await secondLife(page, 'doorstep-run');
	const out = await page.evaluate(async () => {
		const g = window.__game as unknown as Hook & { world: { doors: { id: string; x: number; z: number }[] } };
		const frames = async (n: number) => {
			for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
		};
		const texts: string[] = [];
		const pin = () => g.ctx.scene.getObjectByName('chest-pin')?.visible ?? false;
		const go = async (to: string, door: string) => {
			g.do('enterRoom', to, door);
			await frames(6);
			texts.push(...[...document.querySelectorAll('.hud-captions .hud-bark')].map((e) => e.textContent!));
			return pin();
		};
		const first = await go('market-street', 'south');
		const stage = g.hud.doorstep;
		const map = g.minimap.visible;
		await go('village', 'north');
		return { first, stage, map, again: await go('market-street', 'south'), flowers: texts.slice(0, 1).some((t) => t.includes('flowers')) };
	});
	expect(out).toEqual({ first: true, stage: null, map: true, again: false, flowers: false });
});

test('the picture of the chest goes by itself, and never shows once the chest is open', async ({ page }) => {
	test.slow();
	await secondLife(page, 'doorstep-chest');
	const pin = () => page.evaluate(() => !!(window.__game as unknown as Hook).ctx.scene.getObjectByName('chest-pin'));
	await page.evaluate(() => (window.__game as unknown as Hook).do('enterRoom', 'market-street', 'south'));
	expect(await pin()).toBe(true);
	await expect.poll(pin, { timeout: 15_000 }).toBe(false);

	await page.evaluate(() => (window.__game as unknown as Hook).do('nextGeneration'));
	await page.waitForFunction(() => {
		const g = window.__game as unknown as Hook;
		return g.currentRoom === 'village' && g.ctx.entities.player.controllable && g.hud.doorstep === 'chest';
	});
	await page.evaluate(() => (window.__game as unknown as Hook).ctx.entities.player.teleport({ x: -10.4, y: 0, z: -2.6 }));
	await expect(page.locator('.hud-interact')).toBeVisible();
	await page.evaluate(() => (window.__game as unknown as Hook).press('interact'));
	await expect.poll(async () => (await look(page)).stage).toBe('letter');
	await page.evaluate(() => (window.__game as unknown as Hook).do('enterRoom', 'market-street', 'south'));
	expect(await pin()).toBe(false);
	expect(await look(page)).toMatchObject({ letter: false, stage: null });
});

test('a changed door’s label waits for the letter, and is never cut off by the edge', async ({ page }) => {
	test.slow();
	await secondLife(page, 'doorstep-label');
	const seen = await page.evaluate(async () => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const g = window.__game as any;
		const frames = async (n: number) => {
			for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
		};
		Object.assign(g.ctx.kingdom.room('well-yard'), { stateId: 'flooded', changedInGeneration: 2 });
		g.do('enterRoom', 'village');
		const label = () => {
			let words = null;
			g.ctx.scene.traverse((o: { name: string }) => o.name === 'tell-caption' && (words = o));
			return words!;
		};
		/** The label's left and right ends on screen, -1 to 1, or null while it is away. */
		const ends = () => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const o = label() as any, cam = g.ctx.camera;
			if (!o.visible) return null;
			const right = o.position.clone().setFromMatrixColumn(cam.matrixWorld, 0);
			return [-0.5, 0.5].map((s) => o.getWorldPosition(o.position.clone()).addScaledVector(right, s * o.scale.x).project(cam).x);
		};
		const out: { cut: number[]; shown: number; read: number } = { cut: [], shown: 0, read: 0 };
		// By the chest and along the wall beside the west door, where the camera stops short of the edge of the room.
		for (const z of [-2.6, -1, 1, 3, 5]) for (let x = -13; x <= -6; x += 1) {
			g.ctx.entities.player.teleport({ x, y: 0, z });
			g.step(5);
			await frames(4);
			const at = ends();
			if (!at) continue;
			out.shown++;
			if (at[0]! < -1.001 || at[1]! > 1.001) out.cut.push(x, z);
			g.emit('doorstep:stage', { stage: 'letter' });
			await frames(2);
			if (ends()) out.read++;
			g.emit('doorstep:stage', { stage: null });
		}
		return out;
	});
	expect(seen).toMatchObject({ cut: [], read: 0 });
	expect(seen.shown).toBeGreaterThan(0);
});
