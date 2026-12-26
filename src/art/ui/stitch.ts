import { registerCredits } from '@core/credits';
import { registerStrings } from '@core/strings';
import './tapestry.css';

/**
 * The family tapestry (#580): the interface is cloth, and one stitch is one pixel. Patterns are drawn here from
 * charts, as a weaver would, in the set pieces' 12-bit colours, and handed to CSS as custom properties on :root.
 */
const THREAD: Record<string, string> = {
	k: '#110d1a',
	d: '#221a33',
	D: '#2a2040',
	c: '#771111',
	C: '#841818',
	r: '#bb2222',
	g: '#bb8822',
	G: '#ffcc55',
	y: '#ffee99',
	b: '#334488',
};

/** One chart, a string a row and a letter a stitch. Anything not in THREAD is left bare. */
export type Chart = readonly string[];

/** The band's repeat, 16 stitches long: diamonds on the family's crimson, between gold cords. */
const BAND: Chart = [
	'kkkkkkkkkkkkkkkk',
	'gGgGgGgGgGgGgGgG',
	'cccccccccccccccc',
	'cccrGrccccccrccc',
	'ccrGyGrccccrcrcc',
	'cccrGrccccccrccc',
	'cccccccccccccccc',
	'gGgGgGgGgGgGgGgG',
	'kkkkkkkkkkkkkkkk',
];

const CORNER: Chart = [
	'kkkkkkkkk',
	'kGGGGGGGk',
	'kGbbbbbGk',
	'kGbbybbGk',
	'kGbyyybGk',
	'kGbbybbGk',
	'kGbbbbbGk',
	'kGGGGGGGk',
	'kkkkkkkkk',
];

const CLOTH: Chart = ['DDdd', 'dddd', 'ddDD', 'dddd'];
const CRIMSON: Chart = ['CCcc', 'cccc', 'ccCC', 'cccc'];

export function stitch(chart: Chart): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = chart[0]!.length;
	canvas.height = chart.length;
	const pen = canvas.getContext('2d')!;
	chart.forEach((row, y) =>
		[...row].forEach((letter, x) => {
			const colour = THREAD[letter];
			if (!colour) return;
			pen.fillStyle = colour;
			pen.fillRect(x, y, 1, 1);
		}),
	);
	return canvas;
}

/** The band on all four sides with its corners: a border-image sliced at 9. */
function frame(): HTMLCanvasElement {
	const band = stitch(BAND);
	const corner = stitch(CORNER);
	const edge = band.height;
	const size = edge * 2 + band.width;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const pen = canvas.getContext('2d')!;
	for (let side = 0; side < 4; side++) {
		pen.save();
		pen.translate(size / 2, size / 2);
		pen.rotate((side * Math.PI) / 2);
		pen.drawImage(band, -band.width / 2, -size / 2);
		pen.drawImage(corner, -size / 2, -size / 2);
		pen.restore();
	}
	return canvas;
}

let woven = false;

/** Put the patterns on :root and credit the fonts. Safe to call from every system that draws interface. */
export function weaveInterface(): void {
	registerStrings({ 'credits.fonts': 'The words are set in these typefaces.' });
	registerCredits('credits.fonts', [
		{ title: 'Grenze Gotisch', author: 'Omnibus-Type', site: 'Google Fonts', licence: 'SIL OFL 1.1', url: 'https://github.com/Omnibus-Type/Grenze-Gotisch' },
		{ title: 'Alegreya Sans', author: 'Juan Pablo del Peral, Huerta Tipografica', site: 'Google Fonts', licence: 'SIL OFL 1.1', url: 'https://github.com/huertatipografica/Alegreya-Sans' },
	]);
	if (woven || typeof document === 'undefined') return;
	woven = true;
	// Asked for at boot, so the first bubble or card isn't drawn in the fallback and then reflowed.
	for (const font of ["500 1em 'Family Text'", "700 1em 'Family Text'", "1em 'Family Names'"]) document.fonts?.load(font).catch(() => {});
	const root = document.documentElement.style;
	const url = (canvas: HTMLCanvasElement) => `url(${canvas.toDataURL()})`;
	root.setProperty('--ui-woven', url(frame()));
	root.setProperty('--ui-cloth', url(stitch(CLOTH)));
	root.setProperty('--ui-crimson', url(stitch(CRIMSON)));
}
