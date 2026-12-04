import { expect, Fingers, test } from '../game';

// The touch helper itself (#487): a finger lifted while another stays down lifts only that finger.
test('Fingers.up lifts the finger it is given and leaves the others down', async ({ page }) => {
	await page.setContent('<div style="inline-size: 100vw; block-size: 100vh"></div>');
	await page.evaluate(() => {
		const log: string[] = ((window as unknown as { touchLog: string[] }).touchLog = []);
		const ids = (list: TouchList) => [...list].map((t) => t.identifier).join(',');
		for (const type of ['touchstart', 'touchend', 'touchcancel']) document.addEventListener(type, (e) => log.push(`${type} ${ids((e as TouchEvent).changedTouches)} | ${ids((e as TouchEvent).touches)}`));
	});
	const log = () => page.evaluate(() => (window as unknown as { touchLog: string[] }).touchLog.splice(0));
	const fingers = await Fingers.on(page);
	await fingers.down(1, { x: 100, y: 100 });
	await fingers.down(2, { x: 300, y: 100 });
	expect(await log()).toEqual(['touchstart 1 | 1', 'touchstart 2 | 1,2']);

	await fingers.up(2);
	expect(await log(), 'only the second finger lifts').toEqual(['touchend 2 | 1']);
	await fingers.up(1);
	expect(await log()).toEqual(['touchend 1 | ']);
	// A quick tap on its own starts and ends one finger.
	await fingers.tap(3, { x: 200, y: 200 });
	expect(await log()).toEqual(['touchstart 3 | 3', 'touchend 3 | ']);
});
