import { RECIPES } from '../src/systems/juice/recipes';
import { ROOMS } from '../src/systems/world/rooms';
import { expect, gotoGame, test } from './game';
import { arrival, FAMILIES, flowField, HEIRS, legs, outward, playRoom, type BotArgs } from './river-bot';

/**
 * The scripted heir keeps thinking while a blow's pause freezes the game, as a player does, so a pause cut short
 * costs it time to answer. juice/'s pause budget refills with real time, which hand-stepped frames don't pass: the
 * bot hands it over, or later pauses shrink to a frame or two and a room measures deadlier than it plays.
 */
test('the scripted heir gets the pauses a player gets, all the way through a fight', async ({ page }) => {
	const leg = legs('river').find((l) => l.room === 'toll-house')!;
	const room = ROOMS[leg.room]!;
	await gotoGame(page, '/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=bot-pauses');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.evaluate(() => {
		const g = window.__game as unknown as { juice: { lastHitStop: number }; ctx: { bus: { on(type: string, fn: () => void): void } } };
		const pauses: number[] = ((window as unknown as { __pauses: number[] }).__pauses = []);
		for (const blow of ['player:damaged', 'enemy:died']) g.ctx.bus.on(blow, () => pauses.push(g.juice.lastHitStop));
	});
	const args: BotArgs = {
		room: leg.room,
		entry: leg.entry,
		from: room.doors.find((d) => d.id === leg.entry)!.to,
		field: flowField(room, arrival(room, leg.exit!)),
		stops: room.states.base!.props.filter((p) => p.kind === 'pot' || p.kind === 'barrel').map((p) => ({ id: p.id, x: p.x, z: p.z, field: flowField(room, { x: p.x, z: p.z }) })),
		out: outward(room, leg.exit!),
		seed: 1,
		gameSpeed: 1,
		// As Assist does, so the heir lives through enough blows to run the budget dry.
		damageTaken: 0.5,
		heir: HEIRS.find((h) => h.id === 'steady')!,
		family: FAMILIES.find((f) => f.id === 'middle')!,
	};
	const visit = await page.evaluate(playRoom, args);
	const pauses = await page.evaluate(() => (window as unknown as { __pauses: number[] }).__pauses);
	expect(pauses.length, `heavy blows in ${JSON.stringify(visit)}`).toBeGreaterThan(3);
	// Two blows close together may trim one a little.
	expect(Math.min(...pauses), `pauses: ${pauses.join(' ')}`).toBeGreaterThanOrEqual(Math.min(RECIPES.playerDamaged.hitStop, RECIPES.enemyDied.hitStop) - 1);
});
