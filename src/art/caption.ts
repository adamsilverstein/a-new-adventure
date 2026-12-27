import { CanvasTexture, Sprite, SpriteMaterial } from 'three';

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
