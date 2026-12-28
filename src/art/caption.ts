import { CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial, Vector3, type Camera } from 'three';

const NAMES = "'Family Names', Georgia, serif";
export const TEXT = "'Family Text', system-ui, sans-serif";

/** Letters on a sign are at least this tall on screen, in CSS pixels at 100% text (#801). */
const LETTER_PX = 13;
/** However large the text, a sign keeps to this share of the picture's width and height. */
const SHARE = { x: 0.6, y: 0.3 };

const at = new Vector3();

/**
 * How much larger than life a sign is drawn so its letters can be read: 1 on a large screen, more on a phone or with
 * large text. `size` and `letter` are its size and the height of its smallest letters in metres, `height` the picture's in pixels.
 */
export function signScale(sign: Sprite, size: { w: number; h: number }, letter: number, camera: Camera, height: number, textScale: number): number {
	const p = camera.projectionMatrix.elements;
	const depth = -sign.getWorldPosition(at).applyMatrix4(camera.matrixWorldInverse).z;
	if (depth <= 0 || height <= 0) return 1;
	const px = (letter * p[5]! * height) / (2 * depth);
	const most = Math.min((SHARE.x * 2 * depth) / (size.w * p[0]!), (SHARE.y * 2 * depth) / (size.h * p[5]!));
	return Math.max(1, Math.min((LETTER_PX * textScale) / px, most));
}

/** Draw a sign now, and again once the game's own letters are in: a canvas doesn't redraw itself when a font arrives. */
export function lettered(draw: () => void): void {
	draw();
	const fonts = ["400 1em 'Family Names'", "700 1em 'Family Text'"];
	if (document.fonts && !fonts.every((f) => document.fonts.check(f))) void Promise.all(fonts.map((f) => document.fonts.load(f))).then(draw, () => {});
}

/** `nameSprite`'s size in metres, and its line's letters. */
export const NAME_SIGN = { w: 3.6, h: 0.99, letter: 0.26 } as const;

/**
 * A name over someone's head with a line under it, lettered as the HUD letters a guardian: the name in gold
 * blackletter, both edged with night so they need no plate. Null outside a DOM (unit tests).
 */
export function nameSprite(name: string, line: string): Sprite | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = 640;
	canvas.height = 176;
	const g = canvas.getContext('2d');
	if (!g) return null;
	const map = new CanvasTexture(canvas);
	map.colorSpace = SRGBColorSpace;
	const write = (text: string, font: (px: number) => string, size: number, y: number, colour: string) => {
		g.font = font(size);
		const room = canvas.width - 32;
		g.font = font(Math.floor(size * Math.min(1, room / g.measureText(text).width)));
		g.lineWidth = size * 0.22;
		g.strokeText(text, canvas.width / 2, y);
		g.fillStyle = colour;
		g.fillText(text, canvas.width / 2, y);
	};
	const draw = () => {
		g.clearRect(0, 0, canvas.width, canvas.height);
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		g.lineJoin = 'round';
		g.strokeStyle = '#110d1a';
		write(name, (px) => `400 ${px}px ${NAMES}`, 92, 60, '#ffcc55');
		write(line, (px) => `700 ${px}px ${TEXT}`, 46, 136, '#ffeedd');
		map.needsUpdate = true;
	};
	lettered(draw);
	const sprite = new Sprite(new SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false, fog: false }));
	sprite.scale.set(NAME_SIGN.w, NAME_SIGN.h, 1);
	sprite.renderOrder = 10;
	sprite.raycast = () => {};
	return sprite;
}
