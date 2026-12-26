/**
 * Stitches the title lettering (#580): Grenze Gotisch (SIL OFL) sampled onto a grid, one pixel a stitch, then shaded
 * from top to foot in the set pieces' gold ramp with a dithered step, a light upper edge, a dark outline and a crimson
 * drop. Writes src/art/ui/logo.png and prints its size, which title.css needs.
 *
 *   node art-spike/scripts/logo.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../..', import.meta.url));
const font = (await readFile(`${root}src/art/ui/fonts/grenze-gotisch-700.woff2`)).toString('base64');
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
	const page = await browser.newPage();
	const { url, w, h } = await page.evaluate(async (data) => {
		const TEXT = 'A New Adventure';
		const SIZE = 44;
		const RAMP = ['#ffee99', '#ffcc55', '#ffcc55', '#ddaa33', '#ee9944', '#cc7744', '#992211'];
		const face = new FontFace('L', `url(data:font/woff2;base64,${data})`);
		document.fonts.add(await face.load());
		const c = document.createElement('canvas');
		const t = c.getContext('2d', { willReadFrequently: true });
		c.width = 420;
		c.height = 170;
		t.font = `${SIZE}px L`;
		t.fillStyle = '#fff';
		const baseline = Math.round(SIZE * 0.74) + 4;
		t.fillText(TEXT, 4, baseline);
		const ink = t.getImageData(0, 0, c.width, c.height).data;
		const on = (x, y) => x >= 0 && y >= 0 && x < c.width && y < c.height && ink[(y * c.width + x) * 4 + 3] > 118;
		const near = (x, y, r) => {
			for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.hypot(a, b) <= r + 0.3 && on(x + a, y + b)) return true;
			return false;
		};
		const out = document.createElement('canvas');
		out.width = c.width;
		out.height = c.height;
		const pen = out.getContext('2d');
		let box = [c.width, c.height, 0, 0];
		for (let y = 0; y < c.height; y++)
			for (let x = 0; x < c.width; x++) {
				// How far down the capitals this row is.
				const down = (y - (baseline - SIZE * 0.66)) / (SIZE * 0.68);
				let colour = null;
				if (on(x, y)) {
					const f = Math.max(0, Math.min(RAMP.length - 1.01, down * (RAMP.length - 1)));
					colour = !on(x, y - 1) || !on(x - 1, y) ? '#ffeedd' : RAMP[Math.floor(f) + (f % 1 > ((x + y) % 2 ? 0.62 : 0.38) ? 1 : 0)];
				} else if (near(x, y, 1)) colour = '#110d1a';
				else if (near(x - 1, y - 2, 1)) colour = '#771111';
				if (!colour) continue;
				pen.fillStyle = colour;
				pen.fillRect(x, y, 1, 1);
				box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x + 1), Math.max(box[3], y + 1)];
			}
		const cut = document.createElement('canvas');
		cut.width = box[2] - box[0];
		cut.height = box[3] - box[1];
		cut.getContext('2d').drawImage(out, -box[0], -box[1]);
		return { url: cut.toDataURL('image/png'), w: cut.width, h: cut.height };
	}, font);
	const png = Buffer.from(url.split(',')[1], 'base64');
	await writeFile(`${root}src/art/ui/logo.png`, png);
	console.log(`logo ${w}x${h}, ${png.length} bytes`);
} finally {
	await browser.close();
}
