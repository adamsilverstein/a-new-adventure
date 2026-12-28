import type { Page } from '@playwright/test';
import { expect, gotoGame, test, type GameHook } from './game';

/**
 * A boss fight on a phone (#651): the heir stands clear of the boss bar, the hints and the buttons wherever the two are,
 * and a boss out of the picture has a mark at the edge. Measured against the real boxes on the screen. The game's clock
 * is held, so nobody moves but by the test, while the camera goes on following.
 */
type Vec = { x: number; y: number; z: number };
type Projected = { x: number; y: number; z: number };
type Hook = GameHook & {
	guardian: { id: string; state: string; entrance: unknown } | null;
	cinematic: string | null;
	ctx: {
		time: { hitStop(frames: number): void };
		scene: { getObjectByName(name: string): { visible: boolean; position: Vec; children: { children: { material: { color: { getHex(): number } } }[] }[] } | undefined };
		camera: { position: { clone(): { set(x: number, y: number, z: number): { project(c: object): Projected } } } };
		entities: { player: { teleport(to: Vec): void }; damageables: Map<string, { position(): Vec }> };
	};
};
type KneelHook = Omit<Hook, 'guardian'> & {
	guardian: { state: string; x: number; z: number } | null;
	camera: { focus: Vec };
	emit(type: string, payload: unknown): void;
};
declare global {
	interface Window {
		__run(frames: number, ms?: number): void;
		__manual(): void;
	}
}

const ROOMS = [
	// Where each guardian is led, and how far across and along the heir goes: the floor of the room.
	{ room: 'guardian-glade', name: 'the stag', height: 3.4, foes: [[0, 0], [0, -9], [0, 9], [-9, 0], [9, 5]], x: 13, z: 11 },
	{ room: 'ruined-bridge', name: 'the troll', height: 3.2, foes: [[0, 0], [0, -9], [0, 9], [-4, 4]], x: 5, z: 11 },
] as const;

/** Into the room, past the entrance, with the clock then held and frames run by hand. */
async function fight(page: Page, room: string, held = true): Promise<void> {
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
		window.__run = (frames: number, ms?: number) => {
			for (let i = 0; i < frames; i++) {
				now += ms ?? 1000 / 60;
				const due = queue;
				queue = [];
				for (const cb of due) cb(now);
			}
		};
	});
	await gotoGame(page, `/?seed=1&fresh=1&kingdom=duel-${room}&renderer=none`);
	// Past the first card the hints are up, as in a new player's first fight.
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
	await page.evaluate(async ({ room, held }) => {
		window.__manual();
		await new Promise((r) => setTimeout(r, 100));
		const g = window.__game as Hook;
		g.do('enterRoom', room);
		for (let i = 0; i < 400 && (g.cinematic || g.guardian?.entrance); i++) window.__run(1);
		window.__run(20);
		if (held) g.ctx.time.hitStop(1e9);
	}, { room, held });
}

for (const [width, height] of [[844, 390], [568, 320]] as const) {
	for (const { room, name, height: tall, foes, x: across, z: along } of ROOMS) {
		test.describe(`on a ${width}x${height} phone, against ${name}`, () => {
			test.use({ hasTouch: true, isMobile: true, viewport: { width, height } });

			test('the heir is clear of the bar, hints and buttons, and a boss out of sight has its mark', async ({ page }) => {
				// Two hundred places to stand, each with the camera come to rest.
				test.setTimeout(150_000);
				await fight(page, room);
				await expect(page.locator('.hud-teach')).toBeVisible();
				const seen = await page.evaluate(
					({ foes, across, along, tall, width, height }) => {
						const g = window.__game as Hook;
						const { ctx } = g;
						const body = ctx.entities.damageables.get(g.guardian!.id)!;
						const px = (x: number, y: number, z: number) => {
							const p = ctx.camera.position.clone().set(x, y, z).project(ctx.camera);
							return { x: ((p.x + 1) * width) / 2, y: ((1 - p.y) * height) / 2 };
						};
						const boxes = () =>
							[...document.querySelectorAll<HTMLElement>('.hud-guardian > *, .hud-toasts > *, .touch-button, .touch-rest, .touch-menu-button')]
								.filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
								.map((e) => ({ name: e.className, b: e.getBoundingClientRect() }))
								.filter(({ b }) => b.width > 0 && b.height > 0);
						// The hints, Cast and Use come and go: here they stay, since the least room is what is measured.
						for (const el of document.querySelectorAll('.hud-teach, .touch-button')) {
							el.removeAttribute('hidden');
							Object.defineProperty(el, 'hidden', { get: () => false, set: () => {} });
						}
						const hidden: string[] = [];
						const unmarked: string[] = [];
						const stray: string[] = [];
						let looks = 0;
						let away = 0;
						for (const [fx, fz] of foes) {
							body.position = () => ({ x: fx!, y: 1, z: fz! });
							for (let x = -across; x <= across; x += across / 2) {
								for (let z = -along; z <= along; z += along / 4) {
									const d = Math.hypot(x - fx!, z - fz!);
									if (d < 2) continue;
									ctx.entities.player.teleport({ x, y: 0, z });
									window.__run(50, 50);
									looks++;
									const at = `heir ${x.toFixed(1)},${z.toFixed(1)}, boss ${fx},${fz}, ${d.toFixed(1)} m apart`;
									const [feet, head] = [px(x, 0, z), px(x, 1.8, z)];
									const half = Math.abs(px(x + 0.45, 0, z).x - feet.x);
									const under = boxes().filter(({ b }) => feet.x + half > b.left && feet.x - half < b.right && feet.y > b.top && head.y < b.bottom);
									if (under.length || feet.y > height || head.y < 0 || feet.x < 0 || feet.x > width) hidden.push(`${at}: ${under.map((u) => u.name).join(' and ') || 'off the screen'}`);
									// Out of sight: no part of its middle, from the feet to the head, on the screen.
									const shows = [0, tall / 2, tall].some((y) => {
										const p = px(fx!, y, fz!);
										return p.x > 0 && p.x < width && p.y > 0 && p.y < height;
									});
									const pin = ctx.scene.getObjectByName('foe-pin');
									if (!shows) {
										away++;
										if (!pin?.visible) unmarked.push(at);
										else {
											const p = px(pin.position.x, pin.position.y, pin.position.z);
											const on = boxes().filter(({ b }) => p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom);
											if (on.length || p.x < 0 || p.x > width || p.y < 0 || p.y > height) stray.push(`${at}: ${on.map((o) => o.name).join(' and ') || 'off the screen'}`);
										}
									}
								}
							}
						}
						// On the move the camera follows and pulls out behind them: south past the hints, at a run and at a dash.
						const ran: string[] = [];
						for (const speed of [7, 16]) {
							body.position = () => ({ x: 0, y: 1, z: 0 });
							ctx.entities.player.teleport({ x: 1, y: 0, z: 2 });
							window.__run(50, 50);
							for (let z = 2; z <= along; z += speed / 60) {
								ctx.entities.player.teleport({ x: 1, y: 0, z });
								window.__run(1);
								const feet = px(1, 0, z);
								const under = boxes().filter(({ b }) => feet.x > b.left && feet.x < b.right && feet.y > b.top);
								if (under.length) ran.push(`${speed} m/s at ${z.toFixed(1)}: ${under.map((u) => u.name).join(' and ')}`);
							}
						}
						return { looks, away, ran, hidden, unmarked, stray, boxes: boxes().map(({ name, b }) => `${name} ${[b.left, b.top, b.right, b.bottom].map(Math.round).join(' ')}`) };
					},
					{ foes: foes.map((f) => [...f]), across, along, tall, width, height },
				);
				expect(seen.boxes.join(' '), 'the hints were up throughout').toContain('hud-teach');
				expect.soft(seen.hidden, `of ${seen.looks}`).toEqual([]);
				expect.soft(seen.ran, 'running').toEqual([]);
				expect.soft(seen.unmarked, `of ${seen.away}`).toEqual([]);
				expect.soft(seen.stray).toEqual([]);
				expect(seen.away, 'the test does see the boss out of the picture').toBeGreaterThan(0);
			});
		});
	}
}

/** Brings the guardian of `room` to its knees, and Tollan at the far end of the bridge first with `north`. */
async function bringDown(page: Page, room: string, north = false): Promise<void> {
	await fight(page, room, false);
	await page.evaluate(({ troll, north }) => {
		const g = window.__game as unknown as KneelHook;
		const { player } = g.ctx.entities;
		const open = troll ? ['stuck', 'lob-recover'] : ['recover', 'dazed'];
		g.do('setSettings', { damageTaken: 0 });
		// Baited from where its slam falls short, and struck in its openings.
		for (let i = 0, telling = 0; i < 9000 && g.guardian!.state !== 'kneel'; i++) {
			const { state, x, z } = g.guardian!;
			telling = state === 'slam-tell' ? telling + 1 : 0;
			if (open.includes(state) && (!north || z < -5.5)) g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 100, knockback: 6 });
			const past = telling > 40 || state === 'slam' ? 8.5 : 4.4;
			// He follows an heir to the north, and slams towards one to the south, so that the planks hold until he has crossed.
			const to = !north ? z - past : state === 'stalk' ? Math.max(z - 6, -10.8) : Math.min(z + past, 10.8);
			player.teleport({ x: 0, y: 0, z: troll ? to : 0 });
			g.step(1);
		}
	}, { troll: room === 'ruined-bridge', north });
}

for (const [width, height] of [[844, 390], [568, 320]] as const) {
	for (const { room, name, height: tall } of ROOMS) {
		test.describe(`on a ${width}x${height} phone, with ${name} on its knees`, () => {
			test.use({ hasTouch: true, isMobile: true, viewport: { width, height } });

			test('both are clear of the HUD from every side, and stay so until the choice (#750)', async ({ page }) => {
				test.setTimeout(150_000);
				await bringDown(page, room);
				const seen = await page.evaluate(
					({ tall, width, height }) => {
						const g = window.__game as unknown as KneelHook;
						const { player } = g.ctx.entities;
						const { state, x, z } = g.guardian!;
						const boxes = () =>
							[...document.querySelectorAll<HTMLElement>('.hud-hearts, .hud-coins, .hud-tr, .hud-guardian > *, .hud-teach, .hud-bark[data-anchor="world"], .touch-button, .touch-rest, .touch-menu-button')]
								.filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
								.map((e) => e.getBoundingClientRect())
								.filter((b) => b.width > 0 && b.height > 0);
						const hidden = (points: readonly (readonly [number, number, number])[]) => {
							const taken = boxes();
							return points.filter((q) => {
								const p = g.ctx.camera.position.clone().set(...q).project(g.ctx.camera);
								const [px, py] = [((p.x + 1) * width) / 2, ((1 - p.y) * height) / 2];
								return px < 0 || px > width || py < 0 || py > height || taken.some((b) => px > b.left && px < b.right && py > b.top && py < b.bottom);
							}).length;
						};
						const body = [[x, 0.6, z], [x, tall - 0.4, z]] as [number, number, number][];
						for (let a = 0; a < 8; a++) body.push([x + Math.cos((a * Math.PI) / 4) * 1.3, 0.7, z + Math.sin((a * Math.PI) / 4) * 1.3]);
						const looks = ([[2, 1], [-2, 1], [0, 3], [0, -3.2]] as const).map(([dx, dz]) => {
							player.teleport({ x: x + dx, y: 0, z: z + dz });
							window.__run(200);
							const [hx, hz] = [x + dx, z + dz];
							return { from: `${dx},${dz}`, state: g.guardian?.state, body: hidden(body), heir: hidden([[hx, 0, hz], [hx, 1, hz], [hx, 1.8, hz]]) };
						});
						return { state, looks };
					},
					{ tall, width, height },
				);
				expect(seen.state).toBe('kneel');
				for (const look of seen.looks) {
					expect.soft(look.state, `from ${look.from}`).toBe('kneel');
					expect.soft(look.heir, `of the heir, from ${look.from}`).toBe(0);
					// On the smallest phone the edge of Tollan's seat may touch the hints.
					expect.soft(look.body, `of ten points on the guardian, from ${look.from}`).toBeLessThanOrEqual(width < 600 ? 1 : 0);
				}
			});

			test('an heir who walks away to spare it stays in the clear all the way, and the picture never jumps (#750)', async ({ page }) => {
				test.setTimeout(150_000);
				await bringDown(page, room, room === 'ruined-bridge');
				const seen = await page.evaluate(
					({ troll, width, height }) => {
						const g = window.__game as unknown as KneelHook;
						const { x, z } = g.guardian!;
						g.ctx.entities.player.teleport({ x: troll ? -1.3 : x, y: 0, z: z + 2.5 });
						window.__run(200);
						const boxes = () =>
							[...document.querySelectorAll<HTMLElement>('.hud-hearts, .hud-coins, .hud-tr, .hud-guardian > *, .hud-teach, .touch-button, .touch-rest, .touch-menu-button')]
								.filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
								.map((e) => ({ name: e.className, b: e.getBoundingClientRect() }))
								.filter(({ b }) => b.width > 0 && b.height > 0);
						const hidden: string[] = [];
						let [furthest, fastest, stride, frames] = [0, 0, 0, 0];
						let was = { ...g.camera.focus };
						// By the stick to the south door, as far as the choice.
						for (; frames < 600 && g.guardian?.state === 'kneel'; frames++) {
							const p = g.playerPosition!;
							// Tollan's slams may have broken his bridge: past the hole in the east half, and a dash over the one from rail to rail.
							const [toX, toZ] = troll && p.z < -1.5 ? [-1.3, -1] : [0, 14];
							const d = Math.hypot(toX - p.x, toZ - p.z);
							g.move((toX - p.x) / d, (toZ - p.z) / d);
							g.press('dash', troll && Math.abs(p.z) < 0.2);
							window.__run(1);
							const at = g.playerPosition!;
							if (g.guardian?.state !== 'kneel') break;
							stride = Math.max(stride, Math.hypot(at.x - p.x, at.z - p.z));
							const apart = Math.hypot(at.x - x, at.z - z);
							furthest = Math.max(furthest, apart);
							const taken = boxes();
							const under = [0, 1, 1.8].flatMap((y) => {
								const q = g.ctx.camera.position.clone().set(at.x, y, at.z).project(g.ctx.camera);
								const [px, py] = [((q.x + 1) * width) / 2, ((1 - q.y) * height) / 2];
								if (px < 0 || px > width || py < 0 || py > height) return ['off the screen'];
								return taken.filter(({ b }) => px > b.left && px < b.right && py > b.top && py < b.bottom).map(({ name }) => name).slice(0, 1);
							});
							if (under.length > 1) hidden.push(`${apart.toFixed(1)} m: ${under[0]}`);
							const now = g.camera.focus;
							fastest = Math.max(fastest, Math.hypot(now.x - was.x, now.z - was.z));
							was = { ...now };
						}
						g.move(0, 0);
						return { hidden, furthest, fastest, stride, frames };
					},
					{ troll: room === 'ruined-bridge', width, height },
				);
				expect(seen.furthest, "it does walk out of the guardian's reach").toBeGreaterThan(12);
				expect(seen.stride, 'on foot, with no fall on the way').toBeLessThan(0.6);
				expect.soft(seen.hidden, `metres away with the heir hidden, of ${seen.frames} frames`).toEqual([]);
				expect.soft(seen.fastest, 'metres in one frame').toBeLessThan(0.6);
			});
		});
	}
}

for (const { room, name } of ROOMS) {
	test(`the mark of ${name} is red for just as long as its ring is out`, async ({ page }) => {
		await fight(page, room, false);
		const seen = await page.evaluate(() => {
			const g = window.__game as Hook;
			const { ctx } = g;
			const body = ctx.entities.damageables.get(g.guardian!.id)!;
			const real = body.position;
			const wrong: string[] = [];
			let [calm, red] = [0, 0];
			for (let i = 0; i < 1500 && (red < 40 || calm < 40); i++) {
				// It fights beside the heir, and the picture is told it is far away.
				const at = real();
				body.position = () => ({ x: at.x, y: at.y, z: at.z - 40 });
				if (i % 60 === 0) ctx.entities.player.teleport({ x: at.x + 1, y: 0, z: at.z + 4 });
				window.__run(1);
				const { state } = g.guardian!;
				if (/fallen|kneel|yield/.test(state)) break;
				const pin = ctx.scene.getObjectByName('foe-pin')!;
				if (!pin.visible) continue;
				const hex = pin.children[1]!.children[1]!.material.color.getHex().toString(16);
				const telling = state.endsWith('-tell');
				if (telling) red++;
				else calm++;
				if (hex !== (telling ? 'ff3b30' : '7fd8ff')) wrong.push(`${state}: ${hex}`);
			}
			return { calm, red, wrong };
		});
		expect(seen.wrong).toEqual([]);
		expect(seen.red).toBeGreaterThanOrEqual(40);
		expect(seen.calm).toBeGreaterThanOrEqual(40);
	});
}

for (const [name, width, height] of [['phone', 844, 390], ['desktop', 1280, 720]] as const) {
	test.describe(`on a ${name}'s screen of any speed`, () => {
		test.use({ viewport: { width, height }, ...(name === 'phone' && { hasTouch: true, isMobile: true }) });

		for (const hz of [120, 60, 40]) {
			test(`at ${hz} frames a second, an heir who runs from the stag past the edge of the free part doesn't shake`, async ({ page }) => {
				await fight(page, 'guardian-glade', false);
				await page.evaluate(() => {
					const g = window.__game as Hook;
					g.do('setSettings', { damageTaken: 0 });
					g.ctx.entities.damageables.get(g.guardian!.id)!.position = () => ({ x: 0, y: 1, z: -4 });
					g.ctx.entities.player.teleport({ x: 3, y: 0, z: -2 });
					window.__run(90);
				});
				await page.keyboard.down('KeyS');
				const ran = await page.evaluate(({ hz, height }) => {
					const g = window.__game as unknown as Hook;
					const player = g.ctx.entities.player as unknown as { object: { position: Vec; getObjectByName(n: string): { position: Vec } } };
					const rows: { z: number; y: number }[] = [];
					for (let i = 0; i < hz * 1.5; i++) {
						window.__run(1, 1000 / hz);
						const { position: at } = player.object;
						const drawn = at.z + player.object.getObjectByName('heir-rig').position.z;
						const p = g.ctx.camera.position.clone().set(at.x, 0, drawn).project(g.ctx.camera);
						rows.push({ z: drawn, y: ((1 - p.y) * height) / 2 });
					}
					return rows;
				}, { hz, height });
				await page.keyboard.up('KeyS');
				// Up to the wall, after the heir has found their pace.
				const run = ran.slice(Math.round(hz * 0.25)).filter((r) => r.z < 9.5);
				const px = run.slice(2).map((r, i) => Math.abs(r.y - 2 * run[i + 1]!.y + run[i]!.y));
				expect(run.length, 'the heir did run').toBeGreaterThan(hz * 0.5);
				// How much the heir's pace on the screen changes from one frame to the next.
				// Slower screens take longer steps, so what is one smooth start to the eye is more pixels a frame there.
				expect(px.reduce((a, b) => a + b, 0) / px.length, 'pixels, on average').toBeLessThan(0.6);
				expect(Math.max(...px), 'pixels, as the picture begins to go with them').toBeLessThan({ 120: 1, 60: 2, 40: 4 }[hz]!);
			});
		}

		test("with frames dropped, an heir who runs past the edge doesn't shake either", async ({ page }) => {
			await fight(page, 'guardian-glade', false);
			await page.evaluate(() => {
				const g = window.__game as Hook;
				g.do('setSettings', { damageTaken: 0 });
				g.ctx.entities.damageables.get(g.guardian!.id)!.position = () => ({ x: 0, y: 1, z: -4 });
				g.ctx.entities.player.teleport({ x: 3, y: 0, z: -2 });
				window.__run(90);
			});
			/** One frame in four takes twice as long. */
			const record = (frames: number) => page.evaluate(({ frames, height }) => {
				const g = window.__game as unknown as Hook;
				const player = g.ctx.entities.player as unknown as { object: { position: Vec; getObjectByName(n: string): { position: Vec } } };
				const rows: { z: number; y: number; ms: number }[] = [];
				for (let i = 0; i < frames; i++) {
					const ms = (i % 4 === 3 ? 2000 : 1000) / 60;
					window.__run(1, ms);
					const { position: at } = player.object;
					const drawn = at.z + player.object.getObjectByName('heir-rig').position.z;
					const p = g.ctx.camera.position.clone().set(at.x, 0, drawn).project(g.ctx.camera);
					rows.push({ z: drawn, y: ((1 - p.y) * height) / 2, ms });
				}
				return rows;
			}, { frames, height });
			await page.keyboard.down('KeyS');
			const run = (await record(72)).slice(12).filter((r) => r.z < 9.5);
			await page.keyboard.up('KeyS');
			expect(run.length, 'the heir did run').toBeGreaterThan(30);
			// How far each frame is from the line between the one before and the one after.
			const off = run.slice(1, -1).map((r, i) => Math.abs(r.y - run[i]!.y - ((run[i + 2]!.y - run[i]!.y) * r.ms) / (r.ms + run[i + 2]!.ms)));
			expect(off.reduce((a, b) => a + b, 0) / off.length, 'pixels, on average').toBeLessThan(0.25);
		});
	});
}

test.describe('on a tablet', () => {
	test.use({ hasTouch: true, isMobile: true, viewport: { width: 1024, height: 768 } });

	test('the buttons in the corners cost the picture no guardian it had room for', async ({ page }) => {
		await fight(page, 'guardian-glade');
		const seen = await page.evaluate(() => {
			const g = window.__game as Hook;
			const { ctx } = g;
			const body = ctx.entities.damageables.get(g.guardian!.id)!;
			const inside = (x: number, y: number, z: number) => {
				const p = ctx.camera.position.clone().set(x, y, z).project(ctx.camera);
				return Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
			};
			let [looks, whole] = [0, 0];
			for (const [fx, fz] of [[0, 0], [0, -8], [0, 8], [-4, 3]] as const) {
				body.position = () => ({ x: fx, y: 1, z: fz });
				for (let x = -10; x <= 10; x += 5) {
					for (let z = -10; z <= 10; z += 2.5) {
						const d = Math.hypot(x - fx, z - fz);
						if (d < 2 || d > 13) continue;
						ctx.entities.player.teleport({ x, y: 0, z });
						window.__run(50, 50);
						looks++;
						if (inside(fx, 0, fz) && inside(fx, 3.6, fz)) whole++;
					}
				}
			}
			return { looks, whole };
		});
		expect(seen.looks).toBe(126);
		// As many as before the heir was held clear of the HUD.
		expect(seen.whole).toBeGreaterThanOrEqual(116);
	});
});
