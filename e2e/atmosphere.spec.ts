import type { Page } from '@playwright/test';
import type { Camera } from 'three';
import { bootGame, expect, test, gotoGame } from './game';

/**
 * #573: the light and air. CI draws without a GPU, where the game keeps the plain light, so the other
 * specs never compile these shaders there. These force them on, in a small window to keep them quick.
 */
test.use({ viewport: { width: 320, height: 180 } });
// Software GL draws this light two to three times slower than the plain one: its own limit, so no other spec's has to grow.
test.describe.configure({ timeout: 90_000 });

/** Everything the page or WebGL complains of from here on. */
function complaints(page: Page): string[] {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		// The driver's remarks on speed, about the pictures these tests take, come only where the browser draws in software.
		if (/GL Driver Message \([^)]*Performance/.test(m.text())) return;
		if (/THREE\.|WebGL|GL_INVALID|shader/i.test(m.text()) && ['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 600));
	});
	return errors;
}

/** Wait for `n` drawn frames. */
const frames = (page: Page, n = 2) =>
	page.evaluate(
		(left) =>
			new Promise<void>((done) => {
				const next = () => (left-- > 0 ? void requestAnimationFrame(next) : done());
				next();
			}),
		n,
	);

type Air = { mood: { saturation: number; mist: number }; time: number; still: boolean };
const air = (page: Page) => page.evaluate(() => (window.__game as unknown as { air: unknown }).air) as Promise<Air>;

/** The heir's pixels on screen, by where they are: red, green and blue. */
const heir = async (page: Page) => {
	const at = await page.evaluate(() => {
		const { camera } = window.__game!.ctx as unknown as { camera: Camera };
		const { x, z } = window.__game!.playerPosition!;
		const v = camera.position.clone().set(x, 0.9, z).project(camera);
		return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
	});
	const clip = { x: at.x - 40, y: at.y - 50, width: 80, height: 100 };
	/** By layer: player/ writes what is visible every frame. */
	const show = (on: boolean) =>
		page.evaluate((layer) => (window.__game!.ctx as unknown as { entities: { player: { object: { traverse(f: (o: { layers: { set(n: number): void } }) => void): void } } } }).entities.player.object.traverse((o) => o.layers.set(layer)), on ? 0 : 31);
	// The words on so small a screen cover them.
	await page.evaluate(() => void ((window.__game!.ctx as unknown as { overlay: HTMLElement }).overlay.style.visibility = 'hidden'));
	const there = await page.screenshot({ clip });
	await show(false);
	await frames(page, 3);
	const gone = await page.screenshot({ clip });
	await show(true);
	// Only what changes without the heir is the heir: the ground round them has its own tone.
	return page.evaluate(
		async ([width, ...shots]) => {
			const [a, b] = await Promise.all(
				shots.map(async (png) => {
					const image = new Image();
					image.src = `data:image/png;base64,${png}`;
					await image.decode();
					const canvas = document.createElement('canvas');
					canvas.width = image.width;
					canvas.height = image.height;
					const g = canvas.getContext('2d')!;
					g.drawImage(image, 0, 0);
					return g.getImageData(0, 0, image.width, image.height).data;
				}),
			);
			const isHeir = (i: number) => [0, 1, 2].reduce((d, c) => d + Math.abs((a![i + c] ?? 0) - (b![i + c] ?? 0)), 0) > 30;
			const pixels: Record<number, number[]> = {};
			for (let i = 0; i < a!.length; i += 4) {
				// Not their edge, where a pixel is half ground.
				if (![0, -4, 4, -width * 4, width * 4].every((d) => isHeir(i + d))) continue;
				pixels[i] = [a![i]!, a![i + 1]!, a![i + 2]!];
			}
			return pixels;
		},
		[clip.width, there.toString('base64'), gone.toString('base64')] as const,
	);
};

/** How bright and how varied the canvas is: a lost picture is flat black. */
const picture = async (page: Page) => {
	// Without the words: on so small a screen they are much of the picture, and come and go.
	const words = (visibility: string) => page.evaluate((v) => void ((window.__game!.ctx as unknown as { overlay: HTMLElement }).overlay.style.visibility = v), visibility);
	await words('hidden');
	const shot = (await page.locator('canvas').first().screenshot()).toString('base64');
	await words('');
	return page.evaluate(async (png) => {
		const image = new Image();
		image.src = `data:image/png;base64,${png}`;
		await image.decode();
		const canvas = document.createElement('canvas');
		canvas.width = 32;
		canvas.height = 18;
		const g = canvas.getContext('2d')!;
		g.drawImage(image, 0, 0, 32, 18);
		const { data } = g.getImageData(0, 0, 32, 18);
		const light = Array.from({ length: 32 * 18 }, (_, i) => (data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]!) / 3);
		return { mean: light.reduce((a, b) => a + b, 0) / light.length, spread: Math.max(...light) - Math.min(...light) };
	}, shot);
};

/** The painted light is in the picture at the step drawn now, and nothing went wrong on the way to it. */
async function expectDrawn(page: Page, errors: string[]): Promise<void> {
	const drawn = await page.evaluate(() => {
		const { scene, renderer } = window.__game!.ctx as unknown as { scene: { getObjectByName(n: string): unknown }; renderer: { info: { render: { calls: number } }; getContext(): WebGLRenderingContext } };
		return { beyond: scene.getObjectByName('beyond') !== undefined, calls: renderer.info.render.calls, glError: renderer.getContext().getError() };
	});
	expect(errors).toEqual([]);
	expect(drawn).toMatchObject({ beyond: true, glError: 0 });
	expect(drawn.calls).toBeGreaterThan(10);
	expect((await picture(page)).spread).toBeGreaterThan(40);
}

/** What there is to build: every shader the renderer has now, by its key. */
const shaders = (page: Page) => page.evaluate(() => (window.__game!.ctx as unknown as { renderer: { info: { programs: { name: string; cacheKey: string }[] } } }).renderer.info.programs.map((p) => ({ name: p.name, key: p.cacheKey })));

/** At every quality step, with a picture at the last. */
async function everyStep(page: Page, errors: string[]): Promise<void> {
	for (const level of [0, 2, 4, 5]) {
		await page.evaluate((l) => window.__game!.do('setQuality', l), level);
		await frames(page);
	}
	await expectDrawn(page, errors);
}

// The village is in a test further on, which starts there and takes every step anyway.
test('the painted light draws in ruined-bridge at every quality step, without a shader error', async ({ page }) => {
	const errors = complaints(page);
	await bootGame(page, 'air-ruined-bridge', 'air=1&room=ruined-bridge');
	await everyStep(page, errors);
});

test('the painted light draws in old-shrine at every quality step; darkening it and a wave through its grass build no shader, and both end at the door', async ({ page }) => {
	// Two tests' work from one start.
	test.slow();
	const errors = complaints(page);
	await bootGame(page, 'air-old-shrine', 'air=1&room=old-shrine');
	await everyStep(page, errors);

	// Nobody here to knock the heir out through a door while the frames are slow. The painted light at its cheapest step:
	// they all share their shaders (the village's test), and drawn in software the best one takes over a second a frame.
	await page.evaluate(() => {
		window.__game!.do('clearEnemies');
		window.__game!.do('setQuality', 4);
	});
	await expect.poll(async () => (await shaders(page)).map((p) => p.name), { timeout: 60_000 }).toContain('art:grass');
	await frames(page, 3);
	const known = new Set((await shaders(page)).map((p) => p.key));
	const own = await picture(page);
	await page.evaluate(() => {
		window.__game!.do('dimAir', 1, 0.1);
		window.__game!.do('waveGrass', { x: 0, z: 0 }, 4, 1);
	});
	const dim = () => page.evaluate(() => (window.__game as unknown as { air: { dim: number } }).air.dim);
	await expect.poll(dim, { timeout: 30_000 }).toBe(1);
	await frames(page);
	expect((await picture(page)).mean).toBeLessThan(own.mean * 0.95);
	// One that is gone again, a bolt's say, holds nothing up.
	expect((await shaders(page)).filter((p) => !known.has(p.key))).toEqual([]);
	expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('old-shrine');
	await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
	expect(await dim()).toBe(0);
	expect(errors).toEqual([]);
});

for (const room of ['reed-shallows', 'mossy-bridge']) {
	// Without `air=1`, as a machine without a GPU draws it, and CI is one: the water's own shader has to do without the painted light's.
	test(`the water in ${room} draws without the painted light`, async ({ page }) => {
		const errors = complaints(page);
		await bootGame(page, `no-air-${room}`, `room=${room}`);
		const programs = () => page.evaluate(() => (window.__game!.ctx as unknown as { renderer: { info: { programs: { name: string }[] } } }).renderer.info.programs.map((p) => p.name));
		await expect.poll(programs, { timeout: 60_000 }).toContain('art:water');
		await frames(page, 3);
		expect(errors).toEqual([]);
	});
}

test('the painted light draws in the village at every quality step, and stepping builds no shader, so a slow machine never stops for one mid-fight', async ({ page }) => {
	test.slow();
	const errors = complaints(page);
	await bootGame(page, 'air-steps', 'air=1&quality=0&room=village');
	const programs = () => page.evaluate(() => (window.__game!.ctx as unknown as { renderer: { info: { programs: { name: string }[] } } }).renderer.info.programs.map((p) => p.name));
	const built = async () => (await programs()).length;
	// The grass is first drawn a few frames into a room, whatever the step.
	await expect.poll(programs, { timeout: 60_000 }).toContain('art:grass');
	await frames(page, 3);
	const before = await built();
	for (const level of [1, 2, 3, 4, 5]) {
		await page.evaluate((l) => window.__game!.do('setQuality', l), level);
		await frames(page);
	}
	await expectDrawn(page, errors);
	await page.evaluate(() => window.__game!.do('setQuality', 0));
	await frames(page);
	// Half way through a fade, down and up, as in play.
	for (const level of [2, 5, 3]) {
		await page.evaluate((l) => window.__game!.do('setQuality', l, true), level);
		await frames(page);
	}
	expect(await built()).toBe(before);
	expect(errors).toEqual([]);
});

test('the last quality step draws the plain light straight to the canvas, and nothing else', async ({ page }) => {
	const errors = complaints(page);
	await bootGame(page, 'air-last', 'air=1&quality=4&room=village');
	await frames(page, 3);
	/** What one frame draws into besides the canvas, and whether the painted light was on for the scene. */
	const frame = () =>
		page.evaluate(async () => {
			const { renderer, scene } = window.__game!.ctx as unknown as { renderer: { setRenderTarget(t: unknown): void; render(s: unknown, c: unknown): void; getRenderTarget(): unknown }; scene: { getObjectByName(n: string): { visible: boolean } } };
			const seen = { scenes: 0, passes: 0, offscreen: 0, backdrop: false };
			const { render } = renderer;
			renderer.render = function (this: typeof renderer, s, c) {
				if (s === scene) {
					seen.scenes++;
					seen.backdrop ||= scene.getObjectByName('beyond').visible;
				} else seen.passes++;
				if (renderer.getRenderTarget() !== null) seen.offscreen++;
				render.call(this, s, c);
			};
			await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
			renderer.render = render;
			return seen;
		});
	const before = await frame();
	expect(before.passes).toBeGreaterThan(0);
	expect(before.offscreen).toBeGreaterThan(0);
	await page.evaluate(() => window.__game!.do('setQuality', 5));
	await frames(page);
	const last = await frame();
	expect(last.scenes).toBeGreaterThan(0);
	expect(last).toMatchObject({ passes: 0, offscreen: 0, backdrop: false });
	const drawn = await picture(page);
	// The same step as a machine without a GPU draws it, as CI is, with no painted light at all: tone mapped and encoded once, not twice or never.
	// On a GPU this is the same path again, and only the counts above say anything.
	await bootGame(page, 'air-never', 'quality=4&room=village');
	await page.evaluate(() => window.__game!.do('setQuality', 5));
	await frames(page, 3);
	const plain = await picture(page);
	expect(Math.abs(drawn.mean - plain.mean)).toBeLessThan(5);
	expect(Math.abs(drawn.spread - plain.spread)).toBeLessThan(15);
	expect(errors).toEqual([]);
});

test("the last quality step takes the area's own light, so a dull place doesn't wash out the heir", async ({ page }) => {
	await bootGame(page, 'air-heir', 'air=1&quality=4&room=reed-shallows');
	await frames(page, 3);
	/** Where the sun stands between frames, where the mood puts it, and while the scene is drawn. The heir's edge light goes with it: lighting.test.ts. */
	const sun = () =>
		page.evaluate(async () => {
			const { renderer, scene } = window.__game!.ctx as unknown as { renderer: { render(s: unknown, c: unknown): void }; scene: { getObjectByName(n: string): { position: { toArray(): number[] } } } };
			const at = () => scene.getObjectByName('sun').position.toArray();
			const { render } = renderer;
			let drawn: number[] | null = null;
			renderer.render = function (this: typeof renderer, s, c) {
				if (s === scene) drawn = at();
				render.call(this, s, c);
			};
			await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
			renderer.render = render;
			return { drawn: drawn as number[] | null, mood: at() };
		});
	const painted = await sun();
	expect(painted.drawn).toEqual(painted.mood);
	await page.evaluate(() => window.__game!.do('setQuality', 5));
	await frames(page);
	const last = await sun();
	expect(last.mood).toEqual(painted.mood);
	expect(last.drawn).not.toBeNull();
	expect(last.drawn).not.toEqual(last.mood);
});

test("the last quality step keeps the heir's own colours in a dull place", async ({ page }) => {
	// The clock moves only by `step`, or the heir stands differently in the two pictures.
	await page.addInitScript(() => {
		const real = window.requestAnimationFrame.bind(window);
		window.requestAnimationFrame = (cb) => real(() => cb(0));
	});
	const shots: Record<number, number[]>[] = [];
	// CI has no GPU, so the second is the plain light on its own.
	for (const [at, air] of [['heir-last', 'air=1&'], ['heir-plain', '']] as const) {
		await bootGame(page, at, `${air}quality=4&room=reed-shallows`);
		await page.evaluate(() => {
			window.__game!.do('setQuality', 5);
			window.__game!.step(120);
		});
		await frames(page, 3);
		shots.push(await heir(page));
	}
	// The same pixels of both: how many of them differ from the ground depends on the ground's colour.
	const both = Object.keys(shots[0]!).map(Number).filter((i) => shots[1]![i]);
	expect(both.length).toBeGreaterThanOrEqual(20);
	const seen = shots.map((shot) => [0, 1, 2].map((c) => both.reduce((sum, i) => sum + shot[i]![c]!, 0) / both.length));
	// Nearly the same colours, and up to a third brighter: the room's own tone makes the ground dimmer (#668). Washed out, blue would run away from red.
	const by = seen[0]!.map((c, i) => c / seen[1]![i]!);
	for (const k of by) {
		expect(k, `${seen[0]} against ${seen[1]}`).toBeGreaterThan(0.97);
		expect(k, `${seen[0]} against ${seen[1]}`).toBeLessThan(1.33);
	}
	expect(Math.max(...by) - Math.min(...by), `${seen[0]} against ${seen[1]}`).toBeLessThan(0.25);
});

test('the air holds still when reduced motion is turned on during play, and the light eases from one mood to the next through a door', async ({ page }) => {
	const errors = complaints(page);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await bootGame(page, 'air-motion', 'air=1&quality=4');
	// Frames, not seconds: the first ones build every shader, which takes a busy machine longer than a poll waits.
	await frames(page, 3);
	const { time: start, mood: home } = await air(page);
	await frames(page, 3);
	expect((await air(page)).time).toBeGreaterThan(start);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await frames(page);
	expect((await air(page)).still).toBe(true);
	const held = (await air(page)).time;
	await frames(page, 5);
	expect((await air(page)).time).toBe(held);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await frames(page, 4);
	expect((await air(page)).time).toBeGreaterThan(held);

	await page.evaluate(() => window.__game!.do('enterRoom', 'ruined-bridge'));
	await expect.poll(async () => (await air(page)).mood.saturation, { timeout: 30_000 }).toBeLessThan(home.saturation - 0.15);
	expect((await air(page)).mood.mist).toBeGreaterThan(home.mist);
	expect(errors).toEqual([]);
});

test('each hour of an heir\'s life draws without building a shader, rain falls only where there is motion, and a reload keeps the hour (#804)', async ({ page }) => {
	test.slow();
	const errors = complaints(page);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await bootGame(page, 'air-hours', 'air=1&quality=0&room=village');
	const shaders = () => page.evaluate(() => (window.__game!.ctx as unknown as { renderer: { info: { programs: { name: string }[] } } }).renderer.info.programs.map((p) => p.name));
	const drops = () => page.evaluate(() => (window.__game!.ctx as unknown as { scene: { getObjectByName(n: string): { visible: boolean } } }).scene.getObjectByName('rain').visible);
	const live = async (hour: string) => {
		await page.evaluate((h) => {
			(window.__game!.ctx as unknown as { options: { hour: string } }).options.hour = h;
			window.__game!.do('enterRoom', 'village');
		}, hour);
		await frames(page, 6);
	};
	await expect.poll(shaders, { timeout: 60_000 }).toContain('art:grass');
	await live('day');
	const before = await shaders();
	for (const hour of ['dawn', 'evening', 'moon', 'rain']) {
		await live(hour);
		expect(await drops(), hour).toBe(hour === 'rain');
		expect(await shaders(), hour).toEqual(before);
	}
	await expectDrawn(page, errors);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await frames(page, 3);
	expect(await drops()).toBe(false);

	const hour = async () => ((await air(page)) as Air & { hour: string }).hour;
	const load = async () => {
		await gotoGame(page, '/?seed=1&skipIntro=1&air=1&kingdom=air-hours');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	};
	await load();
	expect(await hour()).toBe('day');
	// Before the game reads it: the page saves as it goes, over anything written while it runs.
	await page.addInitScript(() => {
		if (sessionStorage.getItem('aged')) return;
		sessionStorage.setItem('aged', '1');
		const key = 'ana:kingdom:air-hours';
		const save = JSON.parse(localStorage.getItem(key)!) as { generation: number; heir: { generation: number } };
		save.generation = save.heir.generation = 2;
		localStorage.setItem(key, JSON.stringify(save));
	});
	await load();
	const second = await hour();
	expect(second).not.toBe('day');
	await load();
	expect(await hour()).toBe(second);
	expect(errors).toEqual([]);
});

test('the light comes back after the browser drops the WebGL context', async ({ page }) => {
	test.slow();
	await bootGame(page, 'air-context', 'air=1&room=ruined-bridge');
	await frames(page);
	const before = await picture(page);
	expect(before.spread).toBeGreaterThan(40);
	await page.evaluate(async () => {
		const { renderer } = window.__game!.ctx as unknown as { renderer: { domElement: HTMLCanvasElement; getContext(): WebGLRenderingContext } };
		const lose = renderer.getContext().getExtension('WEBGL_lose_context')!;
		const said = (type: string) => new Promise((done) => renderer.domElement.addEventListener(type, done, { once: true }));
		const lost = said('webglcontextlost');
		lose.loseContext();
		await lost;
		// The browser only gives it back once the loss has been handled to the end.
		await new Promise((done) => setTimeout(done, 200));
		const back = said('webglcontextrestored');
		lose.restoreContext();
		await back;
	});
	const errors = complaints(page);
	await frames(page, 4);
	const after = await picture(page);
	expect(errors).toEqual([]);
	expect(Math.abs(after.mean - before.mean)).toBeLessThan(12);
	expect(after.spread).toBeGreaterThan(before.spread * 0.7);
});
