import type { Page } from '@playwright/test';
import { newKingdom } from '../src/core/kingdom';
import { expect, gotoGame, test, type GameHook } from './game';

/**
 * Nothing in a fight may be the first thing to need a shader (#579): building one holds a frame up for 10-20 ms,
 * and the first use is often a warning or the biggest hit. Each case is drawn for real, then the renderer is asked
 * what it built. An area has its own lights, and shaders with them, so both are played.
 */

interface Program {
	cacheKey: string;
	type: string;
}
type Hook = GameHook & {
	enemies: { id: string; kind: string; state: string; health: number; x: number; z: number }[];
	projectiles: { x: number; z: number; deflected: boolean }[];
	guardian: { state: string; x: number; z: number; hittable: boolean; kitBody?: boolean } | null;
	magic: { stacks: Record<string, number>; cooldownLeftMs: number };
	emit(type: string, payload: unknown): void;
	ctx: {
		renderer: { info: { programs: Program[]; memory: { geometries: number } }; properties: { get(m: unknown): { programs?: Map<string, Program> } } };
		bus: { emit(type: string, payload: unknown): void };
		scene: { traverse(f: (o: { name: string; visible: boolean; userData: Record<string, unknown> }) => void): void; traverseVisible(f: (o: Seen) => void): void };
		entities: {
			player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void; clone(): object } };
			damageables: { all(): { id: string; subkind?: string; health: number }[] };
		};
	};
};
interface Seen {
	name: string;
	type: string;
	parent?: { name: string };
	material?: unknown;
	getWorldPosition(v: object): { x: number; z: number };
}
interface Tools {
	/** Play `n` steps of 1/60 s, drawing every third: nothing in a fight shows for less. */
	tick(n?: number): void;
	/** Play until `done`, for ten seconds of game time at most; false if it never was. */
	until(done: () => boolean): boolean;
	/** Play one case and record what it built. */
	use(name: string, play: () => boolean | void): void;
	/** Events since the case began. */
	saw(type: string): boolean;
	/** Shaders each case built, and `missed` for a case that never happened. */
	built: Record<string, string[]>;
	missed: string[];
	/** The heir at (x, z) facing +x, healed. */
	place(x: number, z: number): void;
	tap(action: string, frames?: number): void;
}
declare global {
	interface Window {
		__first: Tools;
		__manual(): void;
		__frame(): void;
	}
}

/**
 * Frames come only when the test asks, so a slow machine draws the same ones. The renderer does all its work but the
 * last step: no pixels are filled, which took CI, drawing in software, over a minute a test. Shaders are built the same.
 */
async function boot(page: Page, kingdom: string, room: string): Promise<void> {
	await page.addInitScript(() => {
		for (const draw of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced'] as const) WebGL2RenderingContext.prototype[draw] = () => {};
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
		window.__frame = () => {
			now += 50;
			const due = queue;
			queue = [];
			for (const cb of due) cb(now);
		};
	});
	await page.setViewportSize({ width: 320, height: 180 });
	// The last heir left this one a shield. It comes with the save: a blow on it here would build what the test should see built.
	const save = { ...newKingdom(kingdom, 1), generation: 2, heir: { name: 'Aldric', generation: 2 }, gift: { kind: 'shield', tier: 2, left: 2, from: 'Bryn' } };
	await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s!), [kingdom, JSON.stringify(save)]);
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&room=${room}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	// Let the frame in flight join the queue.
	await page.evaluate(async () => {
		window.__manual();
		await new Promise((r) => setTimeout(r, 100));
		const g = window.__game as Hook;
		const known = () => new Set(g.ctx.renderer.info.programs.map((p) => p.cacheKey));
		let had = known();
		const users = (p: Program) => {
			const names = new Set<string>();
			g.ctx.scene.traverseVisible((o) => {
				for (const m of [o.material].flat()) if (m && [...(g.ctx.renderer.properties.get(m).programs?.values() ?? [])].includes(p)) names.add(o.name || o.parent?.name || o.type);
			});
			return `${p.type}: ${[...names].slice(0, 4).join(', ')}`;
		};
		// The hook's own log is a short one.
		const log = new Set<string>();
		const emit = g.ctx.bus.emit.bind(g.ctx.bus);
		g.ctx.bus.emit = (type, payload) => {
			log.add(type);
			emit(type, payload);
		};
		const t: Tools = {
			saw: (type) => log.has(type),
			built: {},
			missed: [],
			tick(n = 1) {
				for (let i = 0; i < n; i += 3) {
					g.do('healPlayer', 9);
					window.__frame();
				}
			},
			until(done) {
				for (let i = 0; i < 200; i++) {
					if (done()) return true;
					t.tick();
				}
				return false;
			},
			use(name, play) {
				log.clear();
				had = known();
				const fresh: string[] = [];
				const tick = t.tick;
				t.tick = (n = 1) => {
					for (let i = 0; i < n; i += 3) {
						tick();
						for (const p of g.ctx.renderer.info.programs) if (!had.has(p.cacheKey)) fresh.push(users(p));
						had = known();
					}
				};
				const happened = play();
				t.tick(6);
				t.tick = tick;
				if (happened === false) t.missed.push(name);
				if (fresh.length) t.built[name] = fresh;
			},
			place(x, z) {
				g.do('healPlayer', 9);
				g.ctx.entities.player.teleport({ x, y: 0, z });
				g.ctx.entities.player.facing.set(1, 0, 0);
			},
			tap(action, frames = 1) {
				g.press(action, true);
				t.tick();
				g.press(action, false);
				t.tick(frames);
			},
		};
		window.__first = t;
		// The shield is drawn over the marks too.
		let shield = false;
		g.ctx.scene.traverse((o) => (shield ||= o.name === 'shield-over'));
		if (!shield) t.missed.push('the shield');
		// The room's own arrival: what a load hides.
		t.tick(60);
	});
}

/** What was built in the fight, and proof that the renderer was at work: a room alone needs a couple of dozen shaders. */
const result = (page: Page) =>
	page.evaluate(() => ({ built: window.__first.built, missed: window.__first.missed, drew: (window.__game as Hook).ctx.renderer.info.programs.length > 10 }));

for (const [area, room, x, z] of [
	['forest', 'stag-approach', -2, 3.6],
	['river', 'toll-house', -1, 2],
] as const) {
	test(`an enemy's first arrival, warning and attack build no shader: ${area}`, async ({ page }) => {
		test.slow();
		await boot(page, `first-warnings-${area}`, room);
		await page.evaluate(
			([x, z]) => {
				const g = window.__game as Hook;
				const f = window.__first;
				const foe = (kind: string, dx: number, count?: number) => g.do('spawnEnemy', kind, x + dx, z, count) as string;
				const only = () => g.enemies[0];
				const state = (want: string) => () => only()?.state === want;
				const seen = f.saw;
				g.do('clearEnemies');
				f.place(x, z);

				for (const kind of ['rusher', 'caster', 'tank']) {
					f.use(`${kind} arrives`, () => {
						foe(kind, kind === 'tank' ? 1.9 : 2.4);
						f.tick(50);
					});
					f.use(`${kind} winds up`, () => {
						const up = f.until(state('telegraph'));
						f.tick(6);
						return up;
					});
					f.use(`${kind} attacks`, () => f.until(() => !state('telegraph')()));
					g.do('clearEnemies');
					f.place(x, z);
				}
				f.use('a rusher shows through a boat', () => {
					foe('rusher', 2.4);
					g.do('spawnEnemy', 'tank', x + 2.4, z + 1.3);
					return f.until(() => {
						let shows = false;
						g.ctx.scene.traverseVisible((o) => (shows ||= o.name === 'enemy:hidden'));
						return shows;
					});
				});
				g.do('clearEnemies');
				f.place(x, z);
				f.use('a bolt is turned', () => {
					g.do('spawnPerched', x + 5, z);
					const near = f.until(() => {
						const bolt = g.projectiles[0];
						return bolt !== undefined && Math.hypot(bolt.x - x, bolt.z - z) < 1.4;
					});
					f.tap('attack', 20);
					return near && seen('projectile:deflected');
				});
				g.do('clearEnemies');
				f.place(x, z);
				f.use('a swarm bunches, stings and pops', () => {
					foe('swarm', 2, 7);
					const told = f.until(() => seen('enemy:telegraph'));
					f.until(() => seen('player:damaged'));
					g.do('healPlayer', 9);
					f.tap('dash', 14);
					f.tap('attack', 20);
					return told;
				});
			},
			[x, z] as const,
		);
		expect(await result(page)).toEqual({ built: {}, missed: [], drew: true });
	});

	test(`the first of every blow, kill, spell and setting builds no shader: ${area}`, async ({ page }) => {
		test.slow();
		await boot(page, `first-blows-${area}`, room);
		await page.evaluate(
			([x, z]) => {
				const g = window.__game as Hook;
				const f = window.__first;
				const foe = (kind: string, dx: number, count?: number) => g.do('spawnEnemy', kind, x + dx, z, count) as string;
				const only = () => g.enemies[0];
				const state = (want: string) => () => only()?.state === want;
				const seen = f.saw;
				const weaken = (health: number) => g.ctx.entities.damageables.all().forEach((d) => d.subkind && (d.health = health));
				g.do('clearEnemies');
				f.place(x, z);

				f.use('a hit, a finisher and a kill', () => {
					foe('rusher', 1.7);
					f.tick(44);
					f.tap('attack', 12);
					weaken(20);
					f.tap('attack', 12);
					f.tap('attack', 16);
					weaken(1);
					const { x: ex, z: ez } = only()!;
					f.place(ex - 1.4, ez);
					f.tick(20);
					f.tap('attack', 60);
					return seen('enemy:hit') && seen('enemy:died');
				});
				g.do('clearEnemies');
				f.place(x, z);
				f.use('a tank is hit armoured, broken open, hit bare and beaten', () => {
					foe('tank', 3.6);
					f.tick(44);
					const { x: tx, z: tz } = only()!;
					const blow = (more = {}) => g.emit('player:attack', { origin: { x: tx - 1, y: 0.5, z: tz }, direction: { x: 1, y: 0, z: 0 }, radius: 1.6, damage: 2, knockback: 6, ...more });
					blow();
					f.tick(20);
					blow({ dashStrike: true });
					f.tick(40);
					blow();
					f.tick(20);
					weaken(1);
					blow();
					f.tick(70);
					return seen('enemy:armour-broken') && seen('enemy:died');
				});
				g.do('clearEnemies');
				f.place(x, z);
				f.use('a spell is cast', () => {
					g.emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } });
					f.until(() => g.magic.stacks['ember-charm'] === 1);
					f.tick(30);
					foe('rusher', 4);
					f.tick(44);
					f.tap('cast', 50);
					return seen('spell:cast');
				});
				g.do('clearEnemies');
				f.place(x, z);
				f.use('coins drop', () => {
					g.do('dropLoot', 12, x + 2, z);
					f.tick(40);
				});
				f.use('the colour-safe setting', () => {
					g.do('setSettings', { colourSafe: true });
					foe('rusher', 1.7);
					const up = f.until(state('telegraph'));
					f.tap('attack', 30);
					return up;
				});
			},
			[x, z] as const,
		);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.evaluate(
			([x, z]) => {
				const g = window.__game as Hook;
				const f = window.__first;
				g.do('clearEnemies');
				f.place(x, z);
				f.use('reduced motion', () => {
					g.do('spawnEnemy', 'rusher', x + 1.7, z);
					f.tick(44);
					for (const d of g.ctx.entities.damageables.all()) if (d.subkind) d.health = 1;
					f.tap('attack', 50);
					f.tap('dash', 20);
					return f.saw('enemy:died');
				});
			},
			[x, z] as const,
		);
		expect(await result(page)).toEqual({ built: {}, missed: [], drew: true });
	});
}

// Attacks and end in one go: what a fight has drawn by then decides which shaders are still there when it ends.
for (const [name, room, heirZ] of [
	['stag', 'guardian-glade', 4],
	['troll', 'ruined-bridge', 1.8],
] as const) {
	test(`a guardian's fight builds no shader once it has begun: ${name}`, async ({ page }) => {
		test.slow();
		await boot(page, `first-use-${name}`, room);
		if (name === 'troll') await page.waitForFunction(() => (window.__game as Hook).guardian?.kitBody === true, null, { polling: 100 });
		await page.evaluate(
			([heirZ]) => {
				const g = window.__game as Hook;
				const f = window.__first;
				f.tick(30);
				const beside = () => {
					const { x, z } = g.guardian!;
					return { origin: { x, y: 0.5, z: z - 1.5 }, direction: { x: 0, y: 0, z: 1 }, radius: 1.2, damage: 100, knockback: 6 };
				};
				g.ctx.entities.player.teleport({ x: 0, y: 0, z: heirZ });
				f.use('its attacks', () => {
					f.tick(500);
					return f.saw('enemy:telegraph');
				});
				f.use('it yields', () => {
					for (let i = 0; i < 1000 && g.guardian!.state !== 'kneel'; i++) {
						g.emit('player:attack', beside());
						f.tick();
					}
					f.tick(70);
					// Its gold light is up too, so whatever that draws is counted (#609).
					let light = false;
					g.ctx.scene.traverse((o) => void (light ||= o.name === 'guardian:mercy-outline' && o.visible));
					return light && g.guardian!.state === 'kneel';
				});
				f.use('it is slain', () => {
					g.emit('player:attack', { ...beside(), damage: 1 });
					f.tick(150);
					return f.saw('guardian:resolved');
				});
			},
			[heirZ] as const,
		);
		expect(await result(page)).toEqual({ built: {}, missed: [], drew: true });
	});
}

for (const [area, room] of [
	['village', 'village'],
	['forest', 'woodcutter-camp'],
	['river', 'toll-house'],
] as const) {
	test(`a wall that turns see-through for the first time builds no shader: ${area}`, async ({ page }) => {
		test.slow();
		await boot(page, `first-walls-${area}`, room);
		const cut = await page.evaluate(() => {
			const g = window.__game as Hook & { camera: { cut: string[] } };
			const f = window.__first;
			const seen = new Set<string>();
			g.do('clearEnemies');
			f.use('the heir goes behind everything in the room', () => {
				for (let x = -9; x <= 9; x += 1.5) {
					for (let z = -7; z <= 7; z += 1) {
						f.place(x, z);
						f.tick();
						for (const name of g.camera.cut) seen.add(name);
					}
				}
			});
			return seen.size;
		});
		expect(cut).toBeGreaterThan(2);
		expect(await result(page)).toEqual({ built: {}, missed: [], drew: true });
	});
}

// Its planks and enemies come after the room's walls were made ready, and it is where every heir is surprised (#588).
for (const [area, room, x, z] of [
	['forest', 'mushroom-ring', 3.5, 2.5],
	['river', 'toll-house', -1, 2],
] as const) {
	test(`an ambush builds no shader, wherever the heir runs, and has its doors ready: ${area}`, async ({ page }) => {
		test.slow();
		await boot(page, `first-ambush-${area}`, room);
		const made = await page.evaluate(
			([x, z]) => {
				const g = window.__game as Hook & { surprise: { ambush: { shut: boolean; wave: number; wait: number | null } | null; done: boolean }; currentRoom: string };
				const f = window.__first;
				/** Over the room and up against each barred door, so whatever can hide the heir does. The planks don't: they never turned see-through here. */
				const wander = () => {
					for (let px = -8; px <= 8; px += 2) {
						for (let pz = -6; pz <= 6; pz += 1.5) {
							f.place(px, pz);
							f.tick();
						}
					}
					const barred: Seen[] = [];
					g.ctx.scene.traverseVisible((o) => void (o.name.startsWith('door-slam:') && barred.push(o)));
					for (const planks of barred) {
						const { x: px, z: pz } = planks.getWorldPosition(g.ctx.entities.player.facing.clone());
						for (let back = 0.4; back <= 2.4; back += 0.4) {
							f.place(px, pz - back);
							f.tick();
						}
					}
					return barred.length > 0;
				};
				g.do('setSettings', { damageTaken: 0 });
				g.do('clearEnemies');
				f.place(x, z);
				g.do('armSurprise');
				// What the room keeps ready is drawn as it is entered.
				f.tick(12);
				const models = () => g.ctx.renderer.info.memory.geometries;
				const had = models();
				f.use('the doors slam', () => f.until(() => g.surprise.ambush?.shut === true));
				const made = models() - had;
				for (const wave of [0, 1]) {
					f.use(`wave ${wave + 1} breaks out`, () => {
						const came = f.until(() => g.surprise.ambush?.wave === wave && g.surprise.ambush.wait === null && g.enemies.length > 0);
						f.tick(60);
						return wander() && came;
					});
					g.do('clearEnemies');
				}
				f.use('the doors open', () => {
					const over = f.until(() => g.surprise.ambush === null && g.surprise.done);
					f.tick(120);
					return over;
				});
				return made;
			},
			[x, z] as const,
		);
		expect(made, 'models first drawn as the doors slam').toBe(0);
		expect(await result(page)).toEqual({ built: {}, missed: [], drew: true });
	});
}
