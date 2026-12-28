import type { Page } from '@playwright/test';
import { bootGame, buildShaders, expect, type GameHook, gotoGame, test } from './game';

/** The heir's death (#637): the fall is seen, in slow motion and red on grey, and a press goes past it. */

type Hook = GameHook & {
	bus: { on(type: string, fn: () => void): void };
	camera: { position: { y: number } };
	juice: { fall: { on: boolean; slow: number; drained: number } };
	ctx: { renderer: { info: { programs: { cacheKey: string; type: string }[] } }; time: { slow: number } };
};
type Duel = Omit<Hook, 'camera' | 'ctx'> & {
	camera: { position: { x: number; y: number; z: number } };
	cinematic: string | null;
	player: { controllable: boolean };
	guardian: { x: number; z: number } | null;
	ctx: { entities: { player: { position: { x: number; z: number }; facing: { x: number; z: number }; object: { visible: boolean }; teleport(to: { x: number; y: number; z: number }): void } } };
};
declare global {
	interface Window {
		__manual(): void;
		__run(frames: number): void;
	}
}

/** Frames come only when the test asks, so what is measured doesn't depend on how fast the machine draws. */
async function byHand(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const real = window.requestAnimationFrame.bind(window);
		let queue: FrameRequestCallback[] = [];
		let manual = false;
		let now = 0;
		window.requestAnimationFrame = (cb) =>
			manual
				? queue.push(cb)
				: real((t) => {
						if (manual) return void queue.push(cb);
						now = t;
						cb(t);
					});
		window.__manual = () => (manual = true);
		window.__run = (frames) => {
			for (let i = 0; i < frames; i++) {
				now += 1000 / 60;
				const due = queue;
				queue = [];
				for (const cb of due) cb(now);
			}
		};
	});
	await page.setViewportSize({ width: 480, height: 270 });
}

const takeOver = (page: Page) =>
	page.evaluate(async () => {
		window.__manual();
		await new Promise((r) => setTimeout(r, 100));
		window.__run(30);
	});

/** Share of the picture that has colour in it, and how many pixels are the family's red. */
async function colours(page: Page): Promise<{ coloured: number; red: number }> {
	// Without hud/ over it: a place line's cream box is colour too, and on a slow machine it is still up.
	const shot = (await page.locator('canvas').first().screenshot({ style: '#hud { opacity: 0 !important; }' })).toString('base64');
	return page.evaluate(async (src) => {
		const img = new Image();
		img.src = `data:image/png;base64,${src}`;
		await img.decode();
		const c = document.createElement('canvas');
		[c.width, c.height] = [img.width, img.height];
		const g = c.getContext('2d')!;
		g.drawImage(img, 0, 0);
		// The middle of the picture, where the heir is.
		const [w, h] = [img.width, Math.round(img.height * 0.7)];
		const { data } = g.getImageData(0, Math.round(img.height * 0.25), w, h);
		let coloured = 0;
		let red = 0;
		for (let i = 0; i < data.length; i += 4) {
			const [r, gr, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
			if (Math.max(r, gr, b) - Math.min(r, gr, b) > 40) coloured++;
			if (r > 90 && r > 3 * Math.max(gr, b)) red++;
		}
		return { coloured: coloured / (data.length / 4), red };
	}, shot);
}

for (const calm of [false, true]) {
	test(`the heir falls red on grey, and no shader is built for it${calm ? ', with less motion' : ''}`, async ({ page }) => {
		test.setTimeout(90_000);
		if (calm) await page.emulateMedia({ reducedMotion: 'reduce' });
		await byHand(page);
		await bootGame(page, `heir-fall-${calm}`, 'room=stag-approach');
		await buildShaders(page);
		await takeOver(page);
		const before = await colours(page);
		expect(before.coloured).toBeGreaterThan(0.3);
		const seen = await page.evaluate(() => {
			const g = window.__game as Hook;
			const known = new Set(g.ctx.renderer.info.programs.map((p) => p.cacheKey));
			g.do('damagePlayer', 99);
			const far = g.camera.position.y;
			window.__run(57);
			const opacity = (of: string) => Number(getComputedStyle(document.querySelector(of)!).opacity);
			return {
				fall: g.juice.fall,
				words: opacity('.hud-death'),
				name: opacity('.hud-tr'),
				closer: far - g.camera.position.y,
				built: g.ctx.renderer.info.programs.filter((p) => !known.has(p.cacheKey)).map((p) => p.type),
			};
		});
		expect(seen.built).toEqual([]);
		expect(seen.fall).toMatchObject({ on: true, drained: 1 });
		expect(seen.fall.slow).toBeLessThan(0.5);
		expect(seen.words).toBe(0);
		// The HUD's gold and a guardian's bar go with the colour.
		expect(seen.name).toBe(0);
		// With less motion the camera stays where it is.
		if (calm) expect(Math.abs(seen.closer)).toBeLessThan(0.5);
		else expect(seen.closer).toBeGreaterThan(6);
		const fallen = await colours(page);
		expect(fallen.coloured).toBeLessThan(0.02);
		expect(fallen.red).toBeGreaterThan(20);
	});
}

/** Frames from the killing blow to the next heir's card, pressing Interact `at` frames in. */
async function framesToCard(page: Page, kingdom: string, at: number | null): Promise<number> {
	await byHand(page);
	await gotoGame(page, `/?seed=1&fresh=1&kingdom=${kingdom}&renderer=none`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
	await takeOver(page);
	return page.evaluate((press) => {
		const g = window.__game as Hook;
		let card = false;
		g.bus.on('generation:started', () => (card = true));
		g.do('damagePlayer', 99);
		for (let i = 0; i < 400; i++) {
			if (i === press) g.press('interact', true);
			if (press !== null && i === press + 3) g.press('interact', false);
			window.__run(1);
			if (card) return g.ctx.time.slow === 1 ? i : -1;
		}
		return Infinity;
	}, at);
}

test('left alone, the fall is watched and then the card comes', async ({ page }) => {
	const frames = await framesToCard(page, 'fall-left', null);
	// Two seconds and the blow's pause, as long as the black screen it replaced.
	expect(frames).toBeGreaterThan(110);
	expect(frames).toBeLessThanOrEqual(132);
});

test('a press goes past it, but not one from the fight that ended', async ({ page }) => {
	expect(await framesToCard(page, 'fall-early', 5)).toBeGreaterThan(110);
	expect(await framesToCard(page, 'fall-press', 45)).toBeLessThan(55);
});

for (const [name, room, x, z, face] of [
	['in the shallows', 'reed-shallows', 2, 6.2, [1, 0]],
	['at the edge of a pool', 'reed-shallows', 0, 3.85, [0, -1]],
	['by the missing planks of the bridge', 'ruined-bridge', -1.5, -4.95, [0, -1]],
] as const) {
	test(`an heir struck down ${name} lies on dry ground (#661)`, async ({ page }) => {
		await byHand(page);
		await bootGame(page, `fall-dry-${room}-${z * 100}`, `room=${room}&renderer=none`);
		await takeOver(page);
		const lies = await page.evaluate(([x, z, face]) => {
			const g = window.__game as unknown as Duel;
			const heir = g.ctx.entities.player;
			heir.teleport({ x, y: 0, z });
			window.__run(2);
			Object.assign(heir.facing, { x: face[0], z: face[1] });
			g.do('healPlayer', 9);
			(g.ctx as unknown as { run: { pouch: number } }).run.pouch = 12;
			g.do('damagePlayer', 99);
			window.__run(100);
			const dry = (g.ctx.entities as unknown as { dry(x: number, z: number): boolean }).dry;
			const [marker] = (g as unknown as { kingdom: { relics: { coins: number; position: { x: number; z: number } }[] } }).kingdom.relics;
			return {
				wet: [0, 0.5, 1, 1.5, 1.9].filter((m) => !dry(heir.position.x + heir.facing.x * m, heir.position.z + heir.facing.z * m)),
				coins: marker?.coins,
				fromMarker: marker ? Math.hypot(marker.position.x - heir.position.x, marker.position.z - heir.position.z) : null,
			};
		}, [x, z, face] as const);
		expect(lies.wet, 'metres from the feet with no dry floor under them').toEqual([]);
		expect(lies.coins).toBe(12);
		expect(lies.fromMarker, 'metres from the feet to the marker with their coins').toBeLessThan(0.1);
	});
}

test('waits while the game is paused', async ({ page }) => {
	await byHand(page);
	await gotoGame(page, '/?seed=1&fresh=1&kingdom=fall-pause&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
	await takeOver(page);
	const seen = await page.evaluate(async () => {
		const g = window.__game as Hook;
		const words = () => Number(getComputedStyle(document.querySelector('.hud-death')!).opacity);
		const now = () => ({ drained: g.juice.fall.drained, words: words(), generation: g.generation });
		g.do('damagePlayer', 99);
		window.__run(30);
		g.do('openMenu');
		window.__run(2);
		const paused = now();
		window.__run(400);
		const later = now();
		g.do('closeMenu');
		// The dialog says it has closed in a task of its own.
		await new Promise((r) => setTimeout(r, 50));
		window.__run(2);
		window.__run(60);
		return { paused, later, resumed: now() };
	});
	expect(seen.paused.drained).toBeGreaterThan(0.1);
	expect(seen.later).toEqual(seen.paused);
	expect(seen.resumed).toMatchObject({ drained: 1, words: 1, generation: 1 });
});

test('the next heir brings the colour back', async ({ page }) => {
	// Every frame here is drawn, and CI draws in software.
	test.setTimeout(150_000);
	await byHand(page);
	await bootGame(page, 'fall-wake', 'room=stag-approach');
	await takeOver(page);
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('damagePlayer', 99);
		for (let i = 0; i < 300 && g.generation === 1; i++) {
			if (i === 45 || i === 48) g.press('interact', i === 45);
			window.__run(1);
		}
		// Past the new room's fade from black, which would pass for grey.
		window.__run(12);
	});
	expect((await colours(page)).coloured).toBeLessThan(0.1);
	await page.evaluate(() => window.__run(80));
	expect((await colours(page)).coloured).toBeGreaterThan(0.3);
	await expect(page.locator('.hud-tr')).toHaveCSS('opacity', '1');
});

for (const [room, guardian] of [
	['guardian-glade', 'the stag'],
	['ruined-bridge', 'the troll'],
] as const) {
	for (const [when, apart] of [
		['in its entrance', null],
		['beside it', 4],
		// Where the framing that holds them both is half gone (camera/duel.ts).
		['well away from it', 16],
	] as const) {
		test(`the camera comes to an heir killed by ${guardian} ${when}, and to the next one as ever`, async ({ page }) => {
			await byHand(page);
			await gotoGame(page, `/?seed=1&fresh=1&kingdom=fall-${room}-${apart}&renderer=none`);
			await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
			await takeOver(page);
			const seen = await page.evaluate(
				({ room, apart }) => {
					const g = window.__game as unknown as Duel;
					const heir = g.ctx.entities.player;
					const title = () => document.querySelector('.guardian-title')!.checkVisibility();
					/** The camera, from the middle of the body on the ground. */
					const view = () => {
						const { position: p, facing: f } = heir;
						const c = g.camera.position;
						return { up: c.y, across: Math.abs(c.x - p.x - f.x * 0.8), back: c.z - p.z - f.z * 0.8, shown: heir.object.visible, shot: g.cinematic, title: title() };
					};
					g.do('enterRoom', room);
					// Left longer than this, the stag charges a heir who stands there.
					window.__run(apart === null ? 90 : 240);
					const before = { shot: g.cinematic, title: title() };
					if (apart !== null) {
						const { x, z } = g.guardian!;
						heir.teleport({ x: x + Math.sqrt(Math.max(0, apart ** 2 - 11 ** 2)), y: 0, z: z + Math.min(apart, 11) });
						window.__run(10);
					}
					const room0 = g.currentRoom;
					g.do('damagePlayer', 99);
					let jump = 0;
					let last = { ...g.camera.position };
					for (let i = 0; i < 70; i++) {
						window.__run(1);
						const c = g.camera.position;
						jump = Math.max(jump, Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z));
						last = { ...c };
					}
					const fallen = view();
					// The card, then the press that sets the next heir out.
					for (let i = 0; i < 1200 && !(g.generation === 2 && g.player.controllable); i++) {
						if (i % 20 < 2) g.press('interact', i % 20 === 0);
						window.__run(1);
					}
					window.__run(90);
					return { room0, before, jump, fallen, next: { generation: g.generation, up: g.camera.position.y, shown: heir.object.visible, shot: g.cinematic, title: title() } };
				},
				{ room, apart },
			);
			expect(seen.before).toEqual(apart === null ? { shot: 'guardian-entrance', title: true } : { shot: null, title: false });
			expect(seen.room0).toBe(room);
			expect(seen.fallen).toMatchObject({ shown: true, shot: null, title: false });
			// 6 m off, 52 degrees down.
			expect(Math.abs(seen.fallen.up - 4.73)).toBeLessThan(0.3);
			expect(seen.fallen.across).toBeLessThan(0.3);
			expect(Math.abs(seen.fallen.back - 4.29)).toBeLessThan(0.3);
			// One move, with no cut in it.
			expect(seen.jump).toBeLessThan(1.5);
			expect(seen.next).toMatchObject({ generation: 2, shown: true, shot: null, title: false });
			expect(Math.abs(seen.next.up - 13)).toBeLessThan(0.3);
		});
	}
}

test.describe('on a phone', () => {
	test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

	test('a tap goes past it', async ({ page }) => {
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=fall-tap&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
		await page.evaluate(() => window.__game!.do('damagePlayer', 99));
		await page.waitForTimeout(700);
		await page.touchscreen.tap(420, 200);
		await page.waitForFunction(() => window.__game!.events.includes('heir:hurried') && window.__game!.generation === 2);
	});
});
