/** The kit piece a block's id names (`tent-w`, `great-trunk`, `cap-90`), or null to go by its kind, area and shape. */
export type NamedPiece = 'stump' | 'burntTent' | 'tent' | 'campfire' | 'woodpile' | 'toadstool' | 'log' | 'rootBall' | 'fallenCrown' | 'trough' | 'stall' | 'shelf' | 'fence' | 'thicket' | 'ruinWall' | 'debris' | 'spoil' | 'fallenStone' | 'marker' | 'bankStones' | 'earthBank' | 'parapetStub' | 'brokenFlags' | 'menhir';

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
	[/^ruin-/, 'ruinWall'],
	[/^(collapse|shop)-rubble/, 'debris'],
	[/^spoil-/, 'spoil'],
	[/^stone-(s\d|stack)|^lane-s-/, 'fallenStone'],
	[/^aisle-/, 'marker'],
	[/-rocks|^ford-\w+-[we]$/, 'bankStones'],
	[/^bank-(w|mid|e|lip)$/, 'earthBank'],
	[/^bridge-[we]-\d|^bank-rubble$/, 'parapetStub'],
	[/^lip-/, 'brokenFlags'],
	[/^stone-(n\d|[we]$)|^lane-n-/, 'menhir'],
];

export const namedPiece = (id: string): NamedPiece | null => NAMES.find(([pattern]) => pattern.test(id))?.[1] ?? null;

/** Whether a pillar is one of a pair either side of a door or a gate, which have to match. */
export const framesDoor = (id: string): boolean => /^(gate-tower|abutment)-[we]$/.test(id);
