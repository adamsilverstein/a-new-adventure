/** The kit piece a block's id names (`tent-w`, `great-trunk`, `cap-90`), or null to go by its kind, area and shape. */
export type NamedPiece = 'stump' | 'burntTent' | 'tent' | 'campfire' | 'woodpile' | 'toadstool' | 'log' | 'rootBall' | 'fallenCrown' | 'trough' | 'stall' | 'shelf' | 'fence' | 'thicket';

/** First match wins. */
const NAMES: readonly (readonly [RegExp, NamedPiece])[] = [
	[/stump|^char-/, 'stump'],
	[/^tent-ash/, 'burntTent'],
	[/tent/, 'tent'],
	[/campfire/, 'campfire'],
	[/woodpile/, 'woodpile'],
	[/(^|-)cap-\d+$/, 'toadstool'],
	[/(felled|fallen)-log|(^|-)trunk(-|$)/, 'log'],
	[/^root-ball$/, 'rootBall'],
	[/^crown$/, 'fallenCrown'],
	[/trough/, 'trough'],
	[/stall/, 'stall'],
	[/shelf/, 'shelf'],
	[/fence/, 'fence'],
	[/thicket|hedge/, 'thicket'],
];

export const namedPiece = (id: string): NamedPiece | null => NAMES.find(([pattern]) => pattern.test(id))?.[1] ?? null;
