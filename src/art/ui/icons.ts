import type { Chart } from './stitch';

/**
 * Pixel icons for the interface (#580), as SVG so they need no canvas and take their colours from CSS. A letter is a
 * thread: --i-<letter> recolours it (upper and lower case are different threads), or it keeps the colour here.
 */
const THREAD: Record<string, string> = {
	k: '#110d1a',
	d: '#2a2040',
	R: '#dd3322',
	r: '#992211',
	l: '#ffccaa',
	G: '#ffcc55',
	g: '#bb8822',
	y: '#ffee99',
	t: '#ddaa33',
	w: '#ffeedd',
	W: '#ffeedd',
	s: '#aa9988',
	/* The family shield: boards, their shaded side, iron, its shaded side. */
	b: '#8a6a55',
	B: '#5d4538',
	i: '#c3ccd6',
	I: '#7c8896',
};

/** Twelve across, so half a heart ends on a pixel. */
const HEART: Chart = [
	'..kkk..kkk..',
	'.kRRRkkRRRk.',
	'kRllRRRRRRRk',
	'kRlRRRRRRRrk',
	'kRRRRRRRRRrk',
	'.kRRRRRRRrk.',
	'..kRRRRRrk..',
	'...kRRRrk...',
	'....kRrk....',
	'.....kk.....',
];

/** Boards in an iron rim, with an iron boss. */
const SHIELD: Chart = [
	'kkkkkkkkk',
	'kiiiiiiIk',
	'kibbBbBIk',
	'kibiiIBIk',
	'kibiiIBIk',
	'kibIIIBIk',
	'.kibBbIk.',
	'..kiBIk..',
	'...kIk...',
	'....k....',
];

/** The same outline, dark inside a pale edge, as an empty heart is. */
const hollow = (chart: Chart, edge: (x: number) => string): Chart => chart.map((row) => [...row].map((c, x) => (c === '.' ? c : c !== 'k' ? 'd' : edge(x))).join(''));

export const ICONS = {
	heart: HEART,
	/** The same heart spent: dark inside a pale edge. The edge is two threads by turns, so a part container can drop one and read as dashed. */
	heartEmpty: hollow(HEART, (x) => (x % 2 ? 'w' : 'W')),
	/** One blow the family shield can turn (#589), and one it has turned. */
	shield: SHIELD,
	shieldSpent: hollow(SHIELD, () => 's'),
	bag: [
		'...kkkkk...',
		'..kttttk...',
		'...kGGk....',
		'..kGyGGk...',
		'.kGyGGGgk..',
		'kGyGGGGggk.',
		'kGGGGGGggk.',
		'kGGGGGgggk.',
		'.kggggggk..',
		'..kkkkkk...',
	],
	house: [
		'....kk....',
		'...kwwk...',
		'..kwwwsk..',
		'.kwwwwssk.',
		'kwwwwwwssk',
		'kkwwwwsskk',
		'.kwkkwssk.',
		'.kwkkwssk.',
		'.kkkkkkkk.',
	],
	crown: [
		'k...k...k',
		'Gk.kGk.kG',
		'GGkGGGkGG',
		'GyGGyGGgG',
		'GGGrGrGGg',
		'kgggggggk',
	],
	star: [
		'....k....',
		'...kGk...',
		'kkkGyGkkk',
		'kGGyyyGGk',
		'.kGyyyGk.',
		'..kGyGk..',
		'.kGGkGGk.',
		'.kGk.kGk.',
		'..k...k..',
	],
} satisfies Record<string, Chart>;

/** An icon as SVG markup: one path a thread, runs of a row joined. Decorative; label the element round it. */
export function pixelIcon(chart: Chart, className: string): string {
	const threads = new Map<string, string>();
	chart.forEach((row, y) => {
		for (let x = 0; x < row.length; ) {
			const letter = row[x]!;
			let end = x + 1;
			while (row[end] === letter) end++;
			if (THREAD[letter]) threads.set(letter, `${threads.get(letter) ?? ''}M${x} ${y}h${end - x}v1h${x - end}z`);
			x = end;
		}
	});
	const paths = [...threads].map(([letter, d]) => `<path style="fill:var(--i-${letter},${THREAD[letter]})" d="${d}"/>`).join('');
	return `<svg class="${className}" viewBox="0 0 ${chart[0]!.length} ${chart.length}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${paths}</svg>`;
}
