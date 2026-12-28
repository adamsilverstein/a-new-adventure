import { CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial } from 'three';

const NAMES = "'Family Names', Georgia, serif";
const TEXT = "'Family Text', system-ui, sans-serif";

/** Text on a canvas sprite. Null outside a DOM (unit tests). */
export function labelSprite(lines: string[]): Sprite | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 160;
	const g = canvas.getContext('2d');
	if (!g) return null;
	g.fillStyle = 'rgba(20, 14, 6, 0.72)';
	g.beginPath();
	g.roundRect(8, 8, 496, 144, 24);
	g.fill();
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.fillStyle = '#fff3cf';
	g.font = 'bold 52px system-ui, sans-serif';
	g.fillText(lines[0] ?? '', 256, 56);
	g.font = '40px system-ui, sans-serif';
	g.fillText(lines[1] ?? '', 256, 112);
	const sprite = new Sprite(new SpriteMaterial({ map: new CanvasTexture(canvas), depthTest: false, transparent: true }));
	sprite.scale.set(2.4, 0.75, 1);
	sprite.renderOrder = 10;
	// A caption, not geometry: keep it out of others' raycasts.
	sprite.raycast = () => {};
	return sprite;
}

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
	draw();
	// A canvas doesn't redraw itself when a font arrives.
	const fonts = ["400 1em 'Family Names'", "700 1em 'Family Text'"];
	if (document.fonts && !fonts.every((f) => document.fonts.check(f))) void Promise.all(fonts.map((f) => document.fonts.load(f))).then(draw, () => {});
	const sprite = new Sprite(new SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false, fog: false }));
	sprite.scale.set(3.6, 0.99, 1);
	sprite.renderOrder = 10;
	sprite.raycast = () => {};
	return sprite;
}

/** A name by itself, small, edged with night so it needs no plate. Null outside a DOM (unit tests). */
export function edgedName(name: string): Sprite | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = 384;
	canvas.height = 72;
	const g = canvas.getContext('2d');
	if (!g) return null;
	const map = new CanvasTexture(canvas);
	map.colorSpace = SRGBColorSpace;
	const draw = () => {
		g.clearRect(0, 0, canvas.width, canvas.height);
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		g.lineJoin = 'round';
		g.font = `700 44px ${TEXT}`;
		const size = 44 * Math.min(1, (canvas.width - 24) / g.measureText(name).width);
		g.font = `700 ${size}px ${TEXT}`;
		g.lineWidth = size * 0.24;
		g.strokeStyle = '#110d1a';
		g.strokeText(name, canvas.width / 2, canvas.height / 2);
		g.fillStyle = '#ffeedd';
		g.fillText(name, canvas.width / 2, canvas.height / 2);
		map.needsUpdate = true;
	};
	draw();
	// A canvas doesn't redraw itself when a font arrives.
	const font = "700 1em 'Family Text'";
	if (document.fonts && !document.fonts.check(font)) void document.fonts.load(font).then(draw, () => {});
	const sprite = new Sprite(new SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false, fog: false }));
	sprite.scale.set(1.9, 0.356, 1);
	sprite.renderOrder = 10;
	sprite.raycast = () => {};
	return sprite;
}
