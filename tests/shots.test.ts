import { describe, expect, it } from 'vitest';
import type { GameEvents } from '@core/events';
import { Cinematic, gamePose, posePosition } from '../src/systems/camera/cinematic';
import { SEAL_SHOT } from '../src/systems/guardian/cinematic';
import { fallShot } from '../src/systems/guardian/fall';

describe('the camera through the real shots', () => {
	const middle = { x: 0, z: 0 };
	const shots: [string, GameEvents['cinematic:request']][] = [
		...(['full', 'short', 'still'] as const).flatMap((kind) =>
			(['old-stag', 'fawn', 'troll'] as const).flatMap((form) =>
				[-60, 40].map((yawDeg): [string, GameEvents['cinematic:request']] => [`${form}, ${kind}, from ${yawDeg}`, fallShot(form, kind, middle, { side: 1, f: { x: 0, z: 1 }, yawDeg }, { x: 1.5, z: 1 })]),
			),
		),
		['the seal', { id: SEAL_SHOT.id, focus: { x: 0, y: SEAL_SHOT.focusY, z: 0 }, distance: SEAL_SHOT.distance, pushMs: SEAL_SHOT.pushMs, holdMs: SEAL_SHOT.holdMs }],
	];

	it.each(shots)('never jumps between two frames once it is up: %s', (_, request) => {
		for (const hz of [60, 120]) {
			const game = gamePose({ x: 1, y: 0, z: 2 });
			const shot = new Cinematic(request, game);
			let was = posePosition(shot.pose(game));
			let most = 0;
			while (!shot.done) {
				shot.advance((1 / hz) * 1000);
				// A still picture cuts back.
				if (shot.done && request.pushMs === 0) break;
				const at = posePosition(shot.pose(game));
				most = Math.max(most, Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z));
				was = at;
			}
			expect(most, `${hz} Hz`).toBeLessThan(39 / hz);
		}
	});
});
