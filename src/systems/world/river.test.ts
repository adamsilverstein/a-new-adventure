import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { boardsAlongZ, bridgeCondition, bridgeLayout, disjoint, millPose, openBanks, riverPieceFor } from './river';
import { RIVER_ROOMS } from './rooms/river';
import { ROOMS } from './rooms';
import { ruinedBridge } from './rooms/river/ruined-bridge';
import type { RoomStateDef } from './rooms/types';

const block = (roomId: string, id: string) => {
	const b = ROOMS[roomId]!.states.base.blocks.find((x) => x.id === id);
	if (!b) throw new Error(`${roomId} has no block ${id}`);
	return b;
};
const area = (rs: { w: number; d: number }[]) => rs.reduce((n, r) => n + r.w * r.d, 0);

describe('river water layout', () => {
	it('cuts overlapping channels into pieces that cover the same water once', () => {
		const channel = { x: 0, z: 0, w: 1.5, d: 16 };
		const cross = { x: 2, z: -3, w: 6, d: 1.5 };
		const pieces = disjoint([channel, cross]);
		expect(area(pieces)).toBeCloseTo(1.5 * 16 + 6 * 1.5 - 1.5 * 1.5);
	});

	it('leaves a bank off wherever another stretch carries the water on', () => {
		const a = { x: 0, z: 0, w: 4, d: 2 };
		const b = { x: 3, z: 0, w: 2, d: 2 };
		const banks = openBanks(a, [a, b]);
		expect(banks.find((s) => s.side === 'e')).toBeUndefined();
		expect(banks.filter((s) => s.side === 'n')).toEqual([{ side: 'n', from: -2, to: 2 }]);
		// A narrower join leaves bank either side of it.
		const narrow = { x: 2.5, z: 0.25, w: 1, d: 1 };
		const east = openBanks(a, [narrow]).filter((s) => s.side === 'e');
		expect(east).toHaveLength(2);
		expect(east[0]).toMatchObject({ from: -1, to: -0.25 });
		expect(east[1]).toMatchObject({ from: 0.75, to: 1 });
	});

	it('joins the stepping-stones channels into one river with no walls across it', () => {
		const blocks = ROOMS['stepping-stones']!.states.base.blocks.filter((b) => b.kind === 'gap');
		const pieces = disjoint(blocks);
		const banked = pieces.map((p) => openBanks(p, pieces));
		// Where cross-n meets channel-w and channel-mid, neither piece draws a lip.
		const crossing = pieces.findIndex((p) => Math.abs(p.z - block('stepping-stones', 'cross-n').z) < 0.01 && p.w < 6);
		expect(crossing).toBeGreaterThanOrEqual(0);
		const sides = banked[crossing]!.map((s) => s.side);
		expect(sides).not.toContain('e');
		expect(sides).not.toContain('w');
	});
});

describe('the troll bridge', () => {
	it('finds the deck between the rails, with a band for every gap and weak plank', () => {
		const layout = bridgeLayout(ruinedBridge.states.base, ruinedBridge.states.base, 'base')!;
		expect(layout.along).toBe('z');
		expect(layout.rect).toMatchObject({ x: 0, w: 5.6, d: 22 });
		expect(layout.deck.w).toBeCloseTo(5);
		expect([...layout.drawn].sort()).toEqual(['rail-e', 'rail-w']);
		expect(layout.gaps).toHaveLength(3);
		expect(layout.condition).toBe('broken');
		// missing-1 and plank-2 cover part of the deck's width, so sound boards fill the rest of their rows.
		expect(layout.fills).toHaveLength(2);
		expect(area(layout.fills)).toBeCloseTo(3 * 1.4 + 2.5 * 1.2);
	});

	it('answers the troll: mended once spared or paid, fallen once slain', () => {
		const base = ruinedBridge.states.base;
		expect(bridgeCondition('base', base)).toBe('broken');
		expect(bridgeCondition('mended', { ...base, tell: { kind: 'mended', label: 'tell.mended' }, deeds: ['spared', 'paid'] })).toBe('mended');
		expect(bridgeCondition('fallen', { ...base, deeds: ['slain'] })).toBe('fallen');
	});

	it('patches the base gaps when mended, and never boards over a hole the state still has', () => {
		const base = ruinedBridge.states.base;
		const whole: RoomStateDef = { ...base, tell: { kind: 'mended', label: 'tell.mended' }, blocks: base.blocks.filter((b) => b.kind !== 'gap' && b.kind !== 'plank') };
		const mended = bridgeLayout(base, whole, 'mended')!;
		expect(mended.look).toBe('mended');
		expect(mended.gaps).toHaveLength(3);
		expect(bridgeLayout(base, { ...base, tell: { kind: 'mended', label: 'tell.mended' } }, 'mended')!.look).toBe('broken');
	});

	it('draws a fallen state that cuts its own break as a broken bridge, placed from the base rails', () => {
		const base = ruinedBridge.states.base;
		const keep = base.blocks.filter((b) => !['rail-w', 'rail-e', 'missing-1', 'plank-1', 'plank-2'].includes(b.id ?? ''));
		// The shape #277's fallen state takes: rail stubs each end, river where the span was, logs across the ends, piers in the river.
		const fallen: RoomStateDef = {
			...base,
			deeds: ['slain'],
			blocks: [
				...keep,
				{ id: 'rail-w-s', kind: 'wall', x: -2.65, z: 6.7, w: 0.3, d: 8.6, h: 1 },
				{ id: 'rail-e-s', kind: 'wall', x: 2.65, z: 6.7, w: 0.3, d: 8.6, h: 1 },
				{ id: 'rail-w-n', kind: 'wall', x: -2.65, z: -9.575, w: 0.3, d: 2.85, h: 1 },
				{ id: 'rail-e-n', kind: 'wall', x: 2.65, z: -9.575, w: 0.3, d: 2.85, h: 1 },
				{ id: 'fallen-log-s', kind: 'rubble', x: 0, z: 2.6, w: 5, d: 0.6, h: 0.6 },
				{ id: 'span-river', kind: 'water', x: 0, z: -2.65, w: 5, d: 10.5 },
				{ id: 'stump-pier-1', kind: 'pillar', x: 0, z: -5, w: 0.8, d: 0.8, h: 0.6 },
				{ id: 'stump-pier-2', kind: 'pillar', x: 0, z: 0, w: 0.8, d: 0.8, h: 0.6 },
				{ id: 'fallen-log-n', kind: 'rubble', x: 0, z: -8.15, w: 5, d: 0.6, h: 0.6 },
			],
		};
		const layout = bridgeLayout(base, fallen, 'fallen')!;
		expect(layout.rect).toMatchObject({ x: 0, z: 0, w: 5.6, d: 22 });
		expect(layout.condition).toBe('fallen');
		expect(layout.look).toBe('broken');
		expect(layout.gaps).toEqual([[-7.9, 2.6]]);
		expect(layout.fills).toEqual([]);
		expect([...layout.drawn].sort()).toEqual(['rail-e-n', 'rail-e-s', 'rail-w-n', 'rail-w-s', 'stump-pier-1', 'stump-pier-2']);
		// Without a break of its own, the kit's fallen bridge.
		expect(bridgeLayout(base, { ...base, blocks: keep }, 'fallen')!.look).toBe('fallen');
	});

	it('is only where a room has a pair of rails', () => {
		expect(bridgeLayout(ROOMS['bridge-foot']!.states.base, ROOMS['bridge-foot']!.states.base, 'base')).toBeNull();
	});
});

describe('door captions', () => {
	it("gives the weir's broken boards their own caption: no floor gave way, the boards are a walk over (#417)", () => {
		const { collapsed } = ROOMS.weir!.states;
		// The boards the caption names: a plank over the tailrace where every crossing was a dash.
		expect(collapsed!.blocks.find((b) => b.id === 'weir-boards')).toMatchObject({ kind: 'plank' });
		// Still drawn as a collapse at the door; only the words are the weir's own.
		expect(collapsed!.tell).toEqual({ kind: 'collapsed-floor', label: 'tell.weir-boards' });
	});
});

describe('the mill', () => {
	it('turns to put its wheel on the mill-race wheel block', () => {
		const mill = block('mill-race', 'mill');
		const wheel = block('mill-race', 'mill-wheel');
		const pose = millPose(mill, wheel);
		expect(pose.yaw).toBeCloseTo(Math.PI / 2);
		// The kit's wheel stands right of centre; the block is left of centre looking out of the east face.
		expect(pose.mirror).toBe(true);
		expect(millPose(mill, null)).toEqual({ yaw: 0, mirror: false, w: mill.w, d: mill.d });
	});
});

describe('footbridges', () => {
	it('lay boards across the way over', () => {
		const deep = (room: string) => ROOMS[room]!.states.base.blocks.filter((b) => b.kind === 'gap' || b.kind === 'water');
		expect(boardsAlongZ(block('mill-race', 'race-bridge'), deep('mill-race'))).toBe(true);
		expect(boardsAlongZ(block('willow-gate', 'jetty'), deep('willow-gate'))).toBe(false);
	});
});

describe('loading', () => {
	it('keeps the river kit out of the first load: world/ only imports it as types or on demand', () => {
		for (const file of ['build.ts', 'index.ts', 'river.ts']) {
			const src = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
			for (const line of src.split('\n').filter((l) => /from '@art\/kit\/river/.test(l))) expect(line, file).toMatch(/^import type /);
		}
		expect(readFileSync(new URL('./index.ts', import.meta.url), 'utf8')).toContain("import('@art/kit/river/index')");
	});
});

describe('river pieces by id', () => {
	it('names pieces only on the block kinds they are meant for', () => {
		expect(riverPieceFor(block('willow-gate', 'willow-gate-w'))).toBe('willow');
		expect(riverPieceFor(block('reed-shallows', 'reeds-sw'))).toBe('reeds');
		expect(riverPieceFor(block('weir', 'weir-post-w'))).toBe('post');
		expect(riverPieceFor(block('river-seal', 'stone-w'))).toBe('standing-stone');
		expect(riverPieceFor(block('bridge-foot', 'fire-ring'))).toBe('campfire');
		// Water, gaps and planks are drawn as water whatever their id.
		expect(block('mill-race', 'mill-pond').kind).toBe('water');
		expect(riverPieceFor(block('mill-race', 'mill-pond'))).toBeNull();
		expect(riverPieceFor({ kind: 'plank', id: 'race-bridge-n' })).toBeNull();
		expect(riverPieceFor({ kind: 'water', id: 'reeds-pool' })).toBeNull();
		expect(riverPieceFor({ kind: 'gap', id: 'willow-channel' })).toBeNull();
		// A kit word inside another name, or on the wrong kind, is no match.
		expect(riverPieceFor({ kind: 'wall', id: 'reed-hut' })).toBeNull();
		expect(riverPieceFor({ kind: 'wall', id: 'stone-wall' })).toBeNull();
		expect(riverPieceFor({ kind: 'rubble', id: 'stepping-stones' })).toBeNull();
	});

	it('leaves every river prop to its own kind: a willow chest is a chest, a reed pot a pot', () => {
		// Props never reach the id rules (build.ts builds them by kind), and none is a block.
		const props = RIVER_ROOMS.flatMap((r) => Object.values(r.states).flatMap((s) => s.props));
		expect(props.find((p) => p.id === 'willow-chest')?.kind).toBe('chest');
		expect(props.find((p) => p.id === 'reed-pot-1')?.kind).toBe('pot');
		const blockIds = new Set(RIVER_ROOMS.flatMap((r) => Object.values(r.states).flatMap((s) => s.blocks.map((b) => b.id))));
		for (const p of props) expect(blockIds.has(p.id), p.id).toBe(false);
	});
});
