import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** What the heir got back from the barred door since the last call: lines shown and sounds played. */
const answers = (page: Page) =>
	page.evaluate(() => {
		const g = window.__game as Any;
		const got = (g.__answers ?? []) as string[];
		g.__answers = [];
		return got;
	});

test('a barred exit looks barred, and walking, swinging or pressing E at it answers with a line and a knock (#209)', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	// forest-edge's shortcut north to the woodcutters' camp is barred until the camp is cleared.
	await bootGame(page, 'blocked-exits', 'room=forest-edge&renderer=none');
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.do('setSettings', { damageTaken: 0 });
		g.__answers = [];
		g.ctx.bus.on('bark:show', ({ id, text }: Any) => g.__answers.push(`line:${id}:${text}`));
		g.ctx.bus.on('fx:sound', ({ cue }: Any) => cue === 'blocked' && g.__answers.push(`sound:${cue}`));
	});
	const look = await page.evaluate(() => {
		const g = window.__game as Any;
		const door = g.ctx.scene.getObjectByName('door:shortcut');
		const open = g.ctx.scene.getObjectByName('door:east');
		return {
			blocked: g.world.doors.find((d: Any) => d.id === 'shortcut').blocked,
			sign: Boolean(door.getObjectByName('exit-barred')),
			arrows: Boolean(door.getObjectByName('exit-arrow')),
			openSign: Boolean(open.getObjectByName('exit-barred')),
			openArrows: Boolean(open.getObjectByName('exit-arrow')),
		};
	});
	// At a glance: barred doors carry a barred mark and no arrows; open ones the reverse.
	expect(look).toEqual({ blocked: true, sign: true, arrows: false, openSign: false, openArrows: true });

	const pause = () => page.evaluate(() => (window.__game as Any).step(200));

	// Walking into it.
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -5 });
		g.move(0, -1);
		g.step(90);
		g.move(0, 0);
	});
	expect(await page.evaluate(() => (window.__game as Any).currentRoom)).toBe('forest-edge');
	const bumped = await answers(page);
	expect(bumped.filter((a) => a.startsWith('line:door-blocked:')).length).toBe(1);
	expect(bumped).toContain('sound:blocked');

	// Standing still on the threshold for 5 s: no more answers. Pushing into it again: one.
	await pause();
	await answers(page);
	await page.evaluate(() => (window.__game as Any).step(300));
	expect((await answers(page)).length).toBeLessThanOrEqual(1);
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.move(0, -1);
		g.step(20);
		g.move(0, 0);
	});
	const pushed = await answers(page);
	expect(pushed.filter((a) => a.startsWith('line:door-blocked:')).length).toBe(1);
	expect(pushed).toContain('sound:blocked');

	// Swinging at it.
	await pause();
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.ctx.entities.player.teleport({ x: 0.3, y: 0, z: -6.3 });
		g.ctx.entities.player.facing.set(0, 0, -1);
		g.press('attack');
		g.step(2);
		g.press('attack', false);
		g.step(2);
	});
	const swung = await answers(page);
	expect(swung.some((a) => a.startsWith('line:door-blocked:'))).toBe(true);
	expect(swung).toContain('sound:blocked');

	// Pressing E at it.
	await pause();
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.ctx.entities.player.teleport({ x: -0.4, y: 0, z: -6.4 });
		g.step(2);
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(2);
	});
	const pressed = await answers(page);
	expect(pressed.some((a) => a.startsWith('line:door-blocked:'))).toBe(true);
	expect(pressed).toContain('sound:blocked');

	// Away from it, swings at nothing get no answer.
	await pause();
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.ctx.entities.player.teleport({ x: -6, y: 0, z: 2 });
		g.press('attack');
		g.step(2);
		g.press('attack', false);
		g.step(30);
	});
	expect(await answers(page)).toEqual([]);
	expect(errors).toEqual([]);
});
