import type { Page } from '@playwright/test';
import { bootGame, expect, noPixels, test } from '../game';

test.beforeEach(async ({ page }) => {
	if (!process.env.SHOTS) await noPixels(page);
});

/** The traveller's two big moments on a phone (#588): the picture and the words leave both people in sight. */
interface Hook {
	cinematic: string | null;
	camera: { cut: string[] };
	surprise: { here: { at: { x: number; z: number } } | null };
	hud: { bodies: { left: number; right: number; top: number; bottom: number }[]; teach: { held: boolean } };
	ctx: {
		kingdom: { room(id: string): { stateId: string }; update(fn: (s: { generation: number; systems: Record<string, unknown> }) => void): void };
		entities: { player: { teleport(p: object): void } };
	};
	do(action: string, ...args: unknown[]): unknown;
	press(action: string, down: boolean): void;
}

/** What the kneeling scene showed, frame by frame. */
interface Seen {
	began: boolean;
	ended: boolean;
	/** A tree faded in some frame. */
	faded: boolean;
	/** Frames after the first with the hint not held back. The traveller's words hold it too, but not for the whole scene. */
	loose: number;
}

/** The traveller's thanks in the village, frame by frame. */
interface Thanks {
	/** Frames with the words up. */
	frames: number;
	/** Of those, the ones with the words over the heir. */
	over: number;
}

/** The scene takes two seconds of play. A busy machine that draws in software needs many more for it. */
const SLOW = 30_000;

const standBy = (page: Page, dx: number, dz: number) =>
	page.evaluate(
		([x, z]) => {
			const g = window.__game as unknown as Hook;
			const { at } = g.surprise.here!;
			g.ctx.entities.player.teleport({ x: at.x + x!, y: 0, z: at.z + z! });
		},
		[dx, dz],
	);

test('a tree in front of the kneeling heir fades, and the thanks in the village cover nobody', async ({ page }) => {
	test.slow();
	await bootGame(page, 'traveller-phone');
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		// A young tree stands just in front of their seat here.
		g.ctx.kingdom.room('stag-approach').stateId = 'flooded';
		g.do('enterRoom', 'stag-approach');
		g.do('clearEnemies');
		g.do('seatTraveller');
	});
	await standBy(page, 1, 1);
	await expect(page.locator('.hud-interact')).toContainText('Give 1 heart');
	// The page notes every frame itself: the scene lasts about two seconds, and on a slow machine a look from
	// outside can come after it.
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		const seen: Seen = { began: false, ended: false, faded: false, loose: 0 };
		(window as unknown as { __kneel: Seen }).__kneel = seen;
		const look = () => {
			if (g.cinematic === 'traveller:kneel') {
				if (seen.began && !g.hud.teach.held) seen.loose++;
				seen.began = true;
				seen.faded ||= g.camera.cut.length > 0;
			} else if (seen.began) seen.ended = true;
			if (!seen.ended) requestAnimationFrame(look);
		};
		look();
		g.press('interact', true);
	});
	const kneel = () => page.evaluate(() => (window as unknown as { __kneel: Seen }).__kneel);
	await expect.poll(async () => (await kneel()).began, { timeout: SLOW, message: 'the scene began' }).toBe(true);
	await page.evaluate(() => (window.__game as unknown as Hook).press('interact', false));
	await expect.poll(async () => (await kneel()).ended, { timeout: SLOW, message: 'the scene ended' }).toBe(true);
	expect(await kneel()).toMatchObject({ faded: true, loose: 0 });

	// The thanks are up for a few seconds only, so the page notes their frames too.
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		const seen: Thanks = { frames: 0, over: 0 };
		(window as unknown as { __thanks: Thanks }).__thanks = seen;
		const look = () => {
			const bark = [...document.querySelectorAll('.hud-bark')].find((e) => e.textContent!.includes('stopped for me'));
			const box = bark?.getBoundingClientRect();
			const [heir] = g.hud.bodies;
			// In its first frame a bubble is not placed yet, and not to be seen.
			if (bark && box && box.width > 0 && Number(getComputedStyle(bark).opacity) > 0 && heir) {
				seen.frames++;
				const face = heir.top + (heir.bottom - heir.top) / 3;
				if (box.left < heir.right && heir.left < box.right && box.top < heir.bottom && face < box.bottom) seen.over++;
			}
			requestAnimationFrame(look);
		};
		g.ctx.kingdom.update((s) => void s.generation++);
		g.do('enterRoom', 'village');
		look();
	});
	await standBy(page, 2, -0.6);
	const thanks = () => page.evaluate(() => (window as unknown as { __thanks: Thanks }).__thanks);
	await expect.poll(async () => (await thanks()).frames, { timeout: SLOW, message: 'frames with the thanks up' }).toBeGreaterThan(2);
	expect((await thanks()).over, 'frames with the thanks over the heir').toBe(0);
});

for (const [width, height] of [[844, 390], [568, 320]] as const) {
	for (const scale of [1, 2]) {
		test(`the thanks keep off a full bank at ${width}x${height}, ${scale * 100}% text`, async ({ page }) => {
			await page.setViewportSize({ width, height });
			await page.addInitScript((s) => localStorage.setItem('ana:settings', JSON.stringify({ textScale: s })), scale);
			await bootGame(page, `traveller-bank-${width}-${scale}`);
			await page.evaluate(() => {
				const g = window.__game as unknown as Hook;
				g.ctx.kingdom.update((s) => {
					(s as unknown as { bank: number }).bank = 1794;
					s.generation = 2;
					s.systems.surprises = { generation: 2, rooms: 0, done: true, last: null, traveller: { generation: 1, heir: 'Bartholomew', roomId: 'mushroom-ring', x: 0, z: 0, helped: true, repaid: null, mourned: false } };
				});
				g.do('enterRoom', 'village');
			});
			await standBy(page, 2, -0.6);
			const thanks = page.locator('.hud-bark', { hasText: 'stopped for me' });
			await expect(thanks).toBeVisible();
			await expect(page.locator('.hud-bank-count')).toHaveText('1794');
			// The purse lands in the pouch meanwhile, and widens the corner.
			await expect(page.locator('.hud-pouch-count')).toHaveText('40');
			const over = await page.evaluate(() => {
				const box = (e: Element) => e.getBoundingClientRect();
				const b = box([...document.querySelectorAll('.hud-bark')].find((e) => e.textContent!.includes('stopped for me'))!);
				const hit = (r: { left: number; right: number; top: number; bottom: number }) => b.left < r.right && r.left < b.right && b.top < r.bottom && r.top < b.bottom;
				const [heir] = (window.__game as unknown as Hook).hud.bodies;
				return {
					corners: [...document.querySelectorAll('.hud-tl > *, .hud-tr')].filter((e) => box(e).width > 0 && hit(box(e))).map((e) => e.className),
					heir: hit({ ...heir!, top: heir!.top + (heir!.bottom - heir!.top) / 3 }),
					onScreen: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight,
				};
			});
			if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bank-${width}-${scale}.png` });
			expect(over).toEqual({ corners: [], heir: false, onScreen: true });
		});
	}
}
