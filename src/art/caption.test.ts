import { PerspectiveCamera, Sprite } from 'three';
import { describe, expect, it } from 'vitest';
import { signScale } from './caption';

/** The game's camera over a sign, as camera/ frames the heir. */
function under(aspect: number): { camera: PerspectiveCamera; sign: Sprite } {
	const camera = new PerspectiveCamera(40, aspect, 0.1, 100);
	camera.position.set(0, 0, 16.5);
	camera.updateMatrixWorld();
	return { camera, sign: new Sprite() };
}

describe('signScale: a sign can be read on every screen', () => {
	const size = { w: 3, h: 0.6 };
	const letter = 0.3;
	const metre = (height: number) => height / (2 * 16.5 * Math.tan(Math.PI / 9));

	it('keeps its own size where its letters are tall enough', () => {
		const { camera, sign } = under(16 / 9);
		expect(signScale(sign, size, letter, camera, 720, 1)).toBe(1);
	});

	it('grows on a phone and with the text setting, to 13 px a letter at 100%', () => {
		const { camera, sign } = under(568 / 320);
		for (const text of [1, 1.5, 2]) expect(signScale(sign, size, letter, camera, 320, text) * letter * metre(320), `${text}`).toBeCloseTo(13 * text);
	});

	it('stops at its share of the picture, however long or large', () => {
		const { camera, sign } = under(568 / 320);
		const long = { w: 6, h: 0.6 };
		expect(signScale(sign, long, letter, camera, 320, 2) * long.w * metre(320)).toBeCloseTo(0.6 * 568);
	});
});
