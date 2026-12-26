import { describe, expect, it } from 'vitest';
import { framesDoor, namedPiece } from './block-names';
import { riverPieceFor } from './river';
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

	it('still names the pieces that rooms rely on', () => {
		for (const [piece, ids] of Object.entries({
			stump: ['forest-edge:stump', 'bramble-path:char', 'guardian-glade:stump-w'],
			fence: ['toll-house:fence-s', 'fishers-hut:drying-fence', 'bridge-foot:garden-fence-e'],
			burntTent: ['woodcutter-camp:tent-ash-e', 'woodcutter-camp:tent-ash-w'],
			tent: ['woodcutter-camp:tent-e', 'woodcutter-camp:tent-w'],
			campfire: ['woodcutter-camp:campfire'],
			woodpile: ['back-alley:woodpile'],
			trough: ['well-yard:trough'],
			stall: ['village:stall', 'market-street:stall-w1'],
			shelf: ['cellar:shelf'],
			thicket: ['well-yard:thicket', 'thorn-maze:hedge-n-w'],
		})) {
			expect(drawnAs(piece), piece).toEqual(expect.arrayContaining(ids));
		}
		expect(drawnAs('burntTent')).toHaveLength(2);
		expect(drawnAs('tent')).toHaveLength(2);
		expect(riverPieceFor({ kind: 'wall', id: 'portcullis' })).toBe('portcullis');
		expect(riverPieceFor({ kind: 'rubble', id: 'fallen-log-club' })).toBe('troll-club');
	});

	it('calls ruins, banks and old stones what they are', () => {
		const expected = {
			ruinWall: ['toll-house:ruin-e', 'toll-house:ruin-s', 'toll-house:ruin-w'],
			debris: ['market-street:shop-rubble', 'pot-corridor:collapse-rubble'],
			spoil: ['pot-corridor:spoil'],
			earthBank: ['otter-holt:bank-e', 'otter-holt:bank-lip', 'otter-holt:bank-mid', 'otter-holt:bank-w'],
			parapetStub: ['mossy-bridge:bank-rubble', 'mossy-bridge:bridge-e', 'mossy-bridge:bridge-w'],
			brokenFlags: ['dash-gap:lip', 'sunken-path:lip', 'sunken-path:lip-moat'],
			menhir: ['guardian-glade:lane-n-e', 'guardian-glade:lane-n-w', 'old-shrine:stone-n1', 'old-shrine:stone-n2', 'old-shrine:stone-n3', 'old-shrine:stone-n4', 'river-seal:stone-e', 'river-seal:stone-w', 'seal-stone:stone-e', 'seal-stone:stone-w'],
		} as const;
		for (const [piece, blocks] of Object.entries(expected)) expect.soft(drawnAs(piece), piece).toEqual(blocks);
		// Water you wade through isn't a stone on the bank.
		expect(namedPiece('ford-shallows')).toBeNull();
	});

	it('leaves blocks that only sound like one to their kind', () => {
		for (const id of ['', 'capstone', 'cap-stone', 'crown-stone', 'trunks', 'rubble-1']) expect(namedPiece(id), id).toBeNull();
	});
});

describe('framesDoor', () => {
	it('names both pillars of each pair either side of a door, and no others', () => {
		const pillars = Object.values(ROOMS).flatMap((room) => Object.values(room.states).flatMap((s) => s.blocks.filter((b) => b.kind === 'pillar' && framesDoor(b.id ?? '')).map((b) => `${room.id}:${b.id}`)));
		expect([...new Set(pillars)].sort()).toEqual(['bridge-foot:abutment-e', 'bridge-foot:abutment-w', 'river-seal:gate-tower-e', 'river-seal:gate-tower-w']);
	});
});
