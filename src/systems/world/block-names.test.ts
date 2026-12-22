import { describe, expect, it } from 'vitest';
import { namedPiece } from './block-names';
import { ROOMS } from './rooms';

/** Every block id in the game that draws as `piece`, by room. */
const drawnAs = (piece: string): string[] =>
	[...new Set(Object.values(ROOMS).flatMap((room) => Object.values(room.states).flatMap((s) => s.blocks.filter((b) => b.id && namedPiece(b.id) === piece).map((b) => `${room.id}:${b.id!.replace(/-\d+$/, '')}`))))].sort();

describe('namedPiece', () => {
	it('draws fallen trees as logs and the mushroom ring as toadstools', () => {
		expect(drawnAs('toadstool')).toEqual(['mushroom-ring:ash-cap', 'mushroom-ring:cap', 'mushroom-ring:giant-cap']);
		for (const id of ['stag-approach:great-trunk', 'fallen-oak:oak-trunk', 'fallen-oak:trunk-w', 'fallen-oak:trunk-e']) expect(drawnAs('log')).toContain(id);
		expect(drawnAs('rootBall')).toEqual(['stag-approach:root-ball']);
		expect(drawnAs('fallenCrown')).toEqual(['stag-approach:crown']);
	});

	it('leaves blocks that only sound like one to their kind', () => {
		for (const id of ['', 'capstone', 'cap-stone', 'crown-stone', 'trunks', 'rubble-1']) expect(namedPiece(id), id).toBeNull();
	});
});
