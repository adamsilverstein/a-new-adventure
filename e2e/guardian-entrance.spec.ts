import type { Page } from '@playwright/test';
import { expect, gotoGame, test, type GameHook } from './game';

/**
 * How the guardians come on (#635). `skipIntro` skips these too, so this spec passes the title and the card itself.
 * From then on the game's clock stands still unless a test moves it: CI draws a frame in up to a second, and a
 * guardian left to itself between two looks has knocked the heir out of the door by the second one.
 */
declare global {
	interface Window {
		/** Milliseconds the clock moves each frame, or null for real time. */
		__frameMs: number | null;
	}
}

type Hook = GameHook & {
	guardian: { form: string; state: string; x: number; z: number; entrance: { kind: string; ms: number } | null } | null;
	cinematic: string | null;
	ctx: {
		kingdom: { update(f: (k: { generation: number; guardians: Record<string, unknown> }) => void): void };
		renderer: { info: { programs: { cacheKey: string }[] } };
		scene: { getObjectByName(name: string): object | undefined };
		camera: { position: { clone(): { set(x: number, y: number, z: number): { project(c: object): { x: number; y: number } } } } };
		entities: { player: { position: { x: number; z: number } } };
	};
};

async function boot(page: Page, kingdom: string): Promise<void> {
	await page.addInitScript(() => {
		const real = window.requestAnimationFrame.bind(window);
		let now = 0;
		let last = 0;
		window.__frameMs = null;
		// Every callback of one frame gets the same time.
		window.requestAnimationFrame = (cb) =>
			real((t) => {
				if (t !== last) now += window.__frameMs ?? t - last;
				last = t;
				cb(now);
			});
	});
	await gotoGame(page, `/?seed=1&fresh=1&kingdom=${kingdom}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	// Past the generation's card.
	await page.waitForFunction(() => {
		const g = window.__game!;
		if (g.events.includes('intro:finished')) return true;
		g.press('interact', true);
		g.step(2);
		g.press('interact', false);
		g.step(10);
		return false;
	});
	await page.evaluate(() => void (window.__frameMs = 0));
}

/** In through a door, read in the same breath: no frame runs in between. */
const walkIn = (page: Page, room: string) =>
	page.evaluate((room) => {
		const g = window.__game as Hook;
		g.do('enterRoom', room);
		return { form: g.guardian!.form, entrance: g.guardian!.entrance!, cinematic: g.cinematic };
	}, room);

const step = (page: Page, seconds: number) => page.evaluate((n) => window.__game!.step(n), Math.round(seconds * 60));

for (const [room, form, name] of [
	['guardian-glade', 'old-stag', 'The Old Stag'],
	['ruined-bridge', 'troll', 'Old Tollan'],
] as const) {
	test(`${form} comes on once: its name, then the bars, and the whole of it in the picture`, async ({ page }) => {
		await page.setViewportSize({ width: 844, height: 390 });
		await boot(page, `entrance-${form}`);
		const first = await walkIn(page, room);
		expect(first).toMatchObject({ form, entrance: { kind: 'full' }, cinematic: 'guardian-entrance' });
		// Read in the same breath as the step: on a slow machine the shot is over before a second look.
		const during = await page.evaluate(() => {
			window.__game!.step(Math.max(0, Math.round(((2200 - (window.__game as Hook).guardian!.entrance!.ms) * 60) / 1000)));
			const title = document.querySelector('.guardian-title p')!;
			const bar = document.querySelector('.hud-guardian-name');
			return { title: title.textContent, titleShown: title.checkVisibility(), barShown: bar?.checkVisibility({ visibilityProperty: true }) ?? false };
		});
		expect(during).toEqual({ title: name, titleShown: true, barShown: false });

		// The rest at four frames a second: the name and the bands go with the shot, and never outstay it.
		const after = await page.evaluate(async () => {
			const g = window.__game as Hook;
			const frame = () => new Promise(requestAnimationFrame);
			const title = document.querySelector<HTMLElement>('.guardian-title')!;
			let frames = 0;
			let outstayed = 0;
			window.__frameMs = 250;
			while (g.cinematic && frames < 20) {
				await frame();
				frames++;
				if (!g.cinematic && !title.hidden) outstayed++;
			}
			window.__frameMs = 0;
			await frame();
			const { x, z } = g.guardian!;
			const p = g.ctx.entities.player.position;
			const on = (x: number, y: number, z: number) => g.ctx.camera.position.clone().set(x, y, z).project(g.ctx.camera).y;
			return { cinematic: g.cinematic, outstayed, stage: g.ctx.scene.getObjectByName('guardian:entrance') !== undefined, top: on(x, 3.4, z), feet: on(p.x, 0, p.z) };
		});
		expect(after).toMatchObject({ cinematic: null, outstayed: 0, stage: false });
		expect(after.top).toBeLessThan(0.95);
		expect(after.feet).toBeGreaterThan(-0.95);
		await expect(page.locator('.guardian-title')).toBeHidden();
		await expect(page.locator('.hud-guardian-name')).toBeVisible();

		// Met already: out and in again, it is simply there. A later heir gets the end of it.
		await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
		expect((await page.evaluate((room) => (window.__game!.do('enterRoom', room), (window.__game as Hook).guardian!.entrance), room))).toBeNull();
		await page.evaluate(() => {
			(window.__game as Hook).ctx.kingdom.update((k) => void k.generation++);
			window.__game!.do('enterRoom', 'village');
		});
		expect((await walkIn(page, room)).entrance.kind).toBe('short');
	});
}

for (const [room, form] of [
	['guardian-glade', 'old-stag'],
	['guardian-glade', 'fawn'],
	['ruined-bridge', 'troll'],
] as const) {
	test(`its shot builds no shader once it is under way: ${form}`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 180 });
		await boot(page, `entrance-shaders-${form}`);
		if (form === 'fawn') {
			await page.evaluate(() =>
				(window.__game as Hook).ctx.kingdom.update((k) => {
					k.generation = 2;
					k.guardians['old-stag'] = { met: [1], fought: 1, spared: 0, slain: 1, paid: 0, gifted: false, lastOutcome: 'slain', disposition: 'hostile', deeds: [{ generation: 1, heirName: 'A', outcome: 'slain' }] };
				}),
			);
		}
		expect((await walkIn(page, room)).form).toBe(form);
		const built = await page.evaluate(async () => {
			const g = window.__game as Hook;
			const frame = () => new Promise(requestAnimationFrame);
			const programs = () => g.ctx.renderer.info.programs.map((p) => p.cacheKey);
			for (let i = 0; i < 4; i++) await frame();
			const had = new Set(programs());
			const late: string[] = [];
			while (g.guardian!.entrance && g.guardian!.entrance.ms < 2600) {
				g.step(4);
				await frame();
				for (const key of programs()) {
					if (had.has(key)) continue;
					had.add(key);
					late.push(`${g.guardian!.entrance?.ms}: ${key.slice(0, 80)}`);
				}
			}
			return late;
		});
		expect(built).toEqual([]);
	});
}

test('a press skips it, and the fight starts as usual', async ({ page }) => {
	await boot(page, 'entrance-skip');
	await walkIn(page, 'guardian-glade');
	const state = await page.evaluate(async () => {
		const g = window.__game as Hook;
		g.step(30);
		g.press('attack', true);
		g.step(2);
		g.press('attack', false);
		// Skipped before its name was up, which must not flash up on the way out.
		await new Promise(requestAnimationFrame);
		const name = Number(document.querySelector<HTMLElement>('.guardian-title')!.style.getPropertyValue('--up'));
		// The camera's way back, and no more.
		g.step(48);
		const back = g.cinematic;
		// Up to its first warning: its charge would knock an idle heir back out of the door.
		for (let i = 0; i < 40 && !g.guardian!.state.endsWith('-tell'); i++) g.step(6);
		return { name, back, state: g.guardian!.state };
	});
	expect(state.name).toBe(0);
	expect(state.back).toBeNull();
	expect(state.state).toMatch(/-tell$/);
});

test('hiding the tab mid-shot holds it, and it ends as usual on the way back', async ({ page }) => {
	await boot(page, 'entrance-hidden');
	await walkIn(page, 'guardian-glade');
	await step(page, 2);
	const hide = (hidden: boolean) =>
		page.evaluate((h) => {
			Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
			Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
			document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
		}, hidden);
	await hide(true);
	const { away, back } = await page.evaluate(async () => {
		const g = window.__game as Hook;
		const frame = () => new Promise(requestAnimationFrame);
		const from = g.guardian!.entrance!.ms;
		// Ten minutes away reach the game as one long frame.
		window.__frameMs = 600_000;
		await frame();
		await frame();
		window.__frameMs = 0;
		return { away: from, back: g.guardian!.entrance?.ms };
	});
	expect(back).toBe(away);
	await hide(false);
	await page.locator('#menu-resume').click();
	await expect.poll(() => page.evaluate(() => (window.__game as unknown as { paused: boolean }).paused)).toBe(false);
	await step(page, 2);
	expect(await page.evaluate(() => (window.__game as Hook).cinematic)).toBeNull();
	await expect(page.locator('.guardian-title')).toBeHidden();
	await expect(page.locator('.hud-guardian-name')).toBeVisible();
});

test('leaving the room mid-shot takes the whole stage down', async ({ page }) => {
	await boot(page, 'entrance-leave');
	await walkIn(page, 'guardian-glade');
	await step(page, 1);
	const left = await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('enterRoom', 'village');
		return { cinematic: g.cinematic, stage: g.ctx.scene.getObjectByName('guardian:entrance') !== undefined };
	});
	expect(left).toEqual({ cinematic: null, stage: false });
	await expect(page.locator('.guardian-title')).toBeHidden();
});

test.describe('with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });
	test('it is one still picture', async ({ page }) => {
		await boot(page, 'entrance-calm');
		expect((await walkIn(page, 'guardian-glade')).entrance.kind).toBe('still');
		const seen = await page.evaluate(async () => {
			const g = window.__game as Hook;
			const at: string[] = [];
			// The camera only moves as a frame is drawn; the first is still the room's own.
			await new Promise(requestAnimationFrame);
			window.__frameMs = 100;
			while (g.cinematic) {
				await new Promise(requestAnimationFrame);
				if (g.cinematic) at.push(JSON.stringify(g.ctx.camera.position));
			}
			await new Promise(requestAnimationFrame);
			return { frames: at.length, places: new Set(at).size, after: at.includes(JSON.stringify(g.ctx.camera.position)) };
		});
		expect(seen.frames).toBeGreaterThan(3);
		// One place for all of it, and another once it is over.
		expect(seen).toMatchObject({ places: 1, after: false });
	});
});
