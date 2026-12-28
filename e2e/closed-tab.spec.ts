import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, passTitle, test, type GameHook } from './game';

/** #830: a closed tab or a reload comes back to the same room, hearts, pouch and fights won. Every other spec that reloads starts in the village (`resume` in core/options.ts). */

type Hook = GameHook & {
	enemies: { id: string; state: string; health: number }[];
	guardian: { state?: string; health?: number } | null;
	surprise: { ambush: { shut: boolean } | null; done: boolean; rooms: number };
	kingdom: { relics: { roomId: string; coins: number }[]; systems: { life: { at: { roomId: string; x: number; z: number } | null; hearts: number } } };
	hud: { barks: string[] };
	world: { smashed?: string[] };
	ctx: {
		time: { speed: number };
		run: { pouch: number; roomsVisited: string[] };
		kingdom: { get(): { systems: Record<string, unknown> }; save(): void };
		entities: { damageables: { get(id: string): { health: number; onDeath?(hit: object): void } | undefined }; player: { teleport(p: object): void; position: { x: number; z: number }; dashing: boolean; facing: { set(x: number, y: number, z: number): void } } };
		bus: { emit(e: string, p: object): void };
	};
};

/** Straight through the game's own hook, on the page. */
const on = <T>(page: Page, f: (g: Hook) => T): Promise<T> => page.evaluate(`(${f.toString()})(window.__game)`) as Promise<T>;

const ready = (page: Page) => page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);

/** An heir out of the village, by way of the forest edge, with the game held still. */
async function setOut(page: Page, kingdom: string): Promise<void> {
	await bootGame(page, kingdom, 'renderer=none&resume=1');
	await on(page, (g) => {
		g.ctx.time.speed = 0;
		g.do('enterRoom', 'forest-edge');
		g.step(30);
	});
}

/** Close the tab and open the game again. */
async function comeBack(page: Page, kingdom: string): Promise<void> {
	await page.goto('about:blank');
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&renderer=none&resume=1`);
	await ready(page);
	await on(page, (g) => void (g.ctx.time.speed = 0));
}

const state = (page: Page) => on(page, (g) => ({ room: g.currentRoom, hearts: g.hearts.hearts, pouch: g.pouch, generation: g.generation, relics: g.kingdom.relics.length }));

test('comes back right after a hit, with the hearts, the pouch and the rooms seen, and says so in one line', async ({ page }) => {
	await setOut(page, 'tab-hit');
	await on(page, (g) => {
		g.ctx.run.pouch = 17;
		g.step(1);
		g.do('damagePlayer', 1.5);
	});
	const before = await state(page);
	expect(before).toMatchObject({ room: 'forest-edge', hearts: 1.5, relics: 0 });
	await comeBack(page, 'tab-hit');
	// Coins the hit knocked loose still lay at their feet.
	expect(await state(page)).toEqual({ ...before, pouch: 17 });
	expect(await on(page, (g) => g.ctx.run.roomsVisited)).toEqual(['village', 'forest-edge']);
	expect(await on(page, (g) => g.events.filter((e) => e === 'generation:started').length)).toBe(0);
	expect(await on(page, (g) => g.hud.barks)).toContain('Back at the forest edge, with one heart and a half.');
});

test('neither a last heart nor a death can be reloaded away', async ({ page }) => {
	await setOut(page, 'tab-last');
	await on(page, (g) => g.do('damagePlayer', 2.75));
	await comeBack(page, 'tab-last');
	expect(await state(page)).toMatchObject({ room: 'forest-edge', hearts: 0.25, generation: 1 });
	await on(page, (g) => g.do('damagePlayer', 1));
	await comeBack(page, 'tab-last');
	expect(await state(page)).toMatchObject({ room: 'village', hearts: 3, generation: 2 });
});

test('whoever was beaten stays beaten, and whoever stood is back on their feet unhurt', async ({ page }) => {
	await setOut(page, 'tab-foes');
	const ids = await on(page, (g) => {
		g.do('enterRoom', 'woodcutter-camp');
		g.step(30);
		return g.enemies.map((e) => e.id);
	});
	expect(ids.length).toBeGreaterThan(1);
	await page.evaluate(([dead, hurt]) => {
		const g = window.__game as unknown as Hook;
		const { damageables } = g.ctx.entities;
		damageables.get(hurt!)!.health = 0.5;
		const foe = damageables.get(dead!)!;
		foe.health = 0;
		foe.onDeath!({ amount: 9, direction: { x: 0, y: 0, z: 1 }, knockback: 0, attackerId: 'player', position: { x: 0, y: 0, z: 0 } });
		g.step(1);
		g.ctx.kingdom.save();
	}, ids);
	await comeBack(page, 'tab-foes');
	const after = await on(page, (g) => {
		g.step(5);
		return g.enemies.map((e) => ({ id: e.id, health: g.ctx.entities.damageables.get(e.id)?.health }));
	});
	expect(after.map((e) => e.id).sort()).toEqual(ids.slice(1).sort());
	expect(after.find((e) => e.id === ids[1])!.health).toBeGreaterThan(0.5);
	// They hold off while the player finds the keys again.
	expect(
		await on(page, (g) => {
			g.step(150);
			return g.hearts.hearts;
		}),
	).toBe(3);
});

test('a tab closed in the middle of a dash over a gap comes back at the door, on the ground', async ({ page }) => {
	await setOut(page, 'tab-dash');
	const mid = await on(page, (g) => {
		g.do('enterRoom', 'dash-gap');
		g.step(30);
		const door = { ...g.ctx.entities.player.position };
		g.ctx.run.pouch = 9;
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 0 });
		g.press('dash', true);
		g.step(3);
		return { dashing: g.ctx.entities.player.dashing, door };
	});
	expect(mid.dashing).toBe(true);
	await comeBack(page, 'tab-dash');
	const back = await on(page, (g) => {
		const { x, z } = g.ctx.entities.player.position;
		g.step(120);
		return { x, z, room: g.currentRoom, pouch: g.pouch, hearts: g.hearts.hearts };
	});
	expect(back).toMatchObject({ room: 'dash-gap', pouch: 9, hearts: 3 });
	expect(back.x).toBeCloseTo(mid.door.x, 1);
	expect(back.z).toBeCloseTo(mid.door.z, 1);
});

test('a guardian on its knees is met again from the room before, unhurt', async ({ page }) => {
	await setOut(page, 'tab-stag');
	await on(page, (g) => {
		g.do('enterRoom', 'stag-approach');
		g.step(10);
		g.do('enterRoom', 'guardian-glade');
		g.step(10);
	});
	const full = await on(page, (g) => g.guardian!.health);
	await on(page, (g) => {
		for (let i = 0; i < 40 && g.guardian?.state !== 'kneel'; i++) {
			g.do('hurtGuardian', 2);
			g.step(30);
			g.do('healPlayer', 9);
		}
	});
	expect(await on(page, (g) => g.guardian?.state)).toBe('kneel');
	await comeBack(page, 'tab-stag');
	expect(await state(page)).toMatchObject({ room: 'stag-approach', generation: 1 });
	expect(
		await on(page, (g) => {
			g.do('enterRoom', 'guardian-glade');
			g.step(5);
			return g.guardian!.health;
		}),
	).toBe(full);
});

test('an ambush closed behind shut doors is still to come, from the room before', async ({ page }) => {
	await setOut(page, 'tab-ambush');
	await on(page, (g) => {
		g.do('enterRoom', 'thorn-maze');
		g.step(5);
		g.do('enterRoom', 'mushroom-ring');
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 2 });
		g.step(5);
		g.do('armSurprise');
		for (let i = 0; i < 1200 && !g.surprise.ambush?.shut; i++) g.step(1);
	});
	expect(await on(page, (g) => g.surprise)).toMatchObject({ ambush: { shut: true }, done: true });
	await comeBack(page, 'tab-ambush');
	expect(await state(page)).toMatchObject({ room: 'thorn-maze' });
	expect(await on(page, (g) => [g.surprise.ambush, g.surprise.done])).toEqual([null, false]);
});

test('a second tab opened on the same life leaves the save and the first tab alone', async ({ page, context }) => {
	await setOut(page, 'tab-two');
	const raw = () => page.evaluate(() => localStorage.getItem('ana:kingdom:tab-two'));
	const before = await raw();
	const second = await context.newPage();
	await gotoGame(second, '/?seed=1&skipIntro=1&kingdom=tab-two&renderer=none&resume=1');
	await ready(second);
	expect(await state(second)).toMatchObject({ room: 'forest-edge' });
	expect(await raw()).toBe(before);
	await expect(page.getByRole('alertdialog')).toBeHidden();
});

test('an old save, or one that names a room that is gone, starts in the village with the pouch lying where it was', async ({ page }) => {
	for (const kind of ['old', 'gone'] as const) {
		const kingdom = `tab-${kind}`;
		await setOut(page, kingdom);
		await on(page, (g) => {
			g.ctx.run.pouch = 12;
			g.step(1);
			g.ctx.kingdom.save();
		});
		// Once away from the game, so nothing it saves on the way out puts the record back.
		await page.goto('/favicon.svg');
		await page.evaluate(
			([k, how]) => {
				const save = JSON.parse(localStorage.getItem(k!)!) as { systems: { life?: { at: { roomId: string } } } };
				if (how === 'old') delete save.systems.life;
				else save.systems.life!.at.roomId = 'no-such-room';
				localStorage.setItem(k!, JSON.stringify(save));
			},
			[`ana:kingdom:${kingdom}`, kind],
		);
		await comeBack(page, kingdom);
		expect(await state(page), kind).toMatchObject({ room: 'village', hearts: 3, pouch: 0, generation: 1, relics: 1 });
	}
});

test('a room that fails as it loads gives way to the village, with the pouch lying where it was', async ({ page }) => {
	await setOut(page, 'tab-fails');
	await on(page, (g) => {
		g.ctx.run.pouch = 12;
		g.step(1);
	});
	await page.goto('about:blank');
	// The room is entered as the title closes, so there is time to break it.
	await page.goto('/?seed=1&kingdom=tab-fails&renderer=none&resume=1');
	await page.waitForFunction(() => document.querySelector('#title-start') !== null);
	await page.evaluate(() => {
		const { bus } = (window.__game as unknown as Hook & { ctx: { bus: { on(type: string, f: (e: { roomId: string }) => void): void } } }).ctx;
		bus.on('room:entered', ({ roomId }) => {
			if (roomId === 'forest-edge') throw new Error('broken on purpose');
		});
	});
	await passTitle(page);
	await expect.poll(() => on(page, (g) => g.currentRoom)).toBe('village');
	expect(await state(page)).toMatchObject({ hearts: 3, pouch: 0, generation: 1, relics: 1 });
	expect(await on(page, (g) => g.kingdom.relics[0]!.roomId)).toBe('forest-edge');
});
