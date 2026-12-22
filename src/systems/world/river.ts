import type { BridgeCondition, WaterBank } from '@art/kit/river/index';
import type { RoomStateId } from '@core/types';
import { subtractRects, type Rect } from './geometry';
import type { BlockDef, RoomStateDef } from './rooms';

/**
 * Pure layout for river rooms (#284): which water goes where, the bridge's
 * deck and the mill's turn. build.ts turns it into river kit pieces; the
 * colliders and pits stay exactly as the room data has them.
 */

const EPS = 1e-4;

const x0 = (r: Rect) => r.x - r.w / 2;
const x1 = (r: Rect) => r.x + r.w / 2;
const z0 = (r: Rect) => r.z - r.d / 2;
const z1 = (r: Rect) => r.z + r.d / 2;
export const overlaps = (a: Rect, b: Rect): boolean => x0(a) < x1(b) - EPS && x0(b) < x1(a) - EPS && z0(a) < z1(b) - EPS && z0(b) < z1(a) - EPS;
const rect = ({ x, z, w, d }: Rect): Rect => ({ x, z, w, d });

/** Whether two rectangles overlap or share a stretch of edge. */
export const meets = (a: Rect, b: Rect): boolean =>
	x0(a) <= x1(b) + EPS && x0(b) <= x1(a) + EPS && z0(a) <= z1(b) + EPS && z0(b) <= z1(a) + EPS && (Math.min(x1(a), x1(b)) - Math.max(x0(a), x0(b)) > EPS || Math.min(z1(a), z1(b)) - Math.max(z0(a), z0(b)) > EPS);

/**
 * `rects` cut into pieces that don't overlap. Rectangles that share a whole edge
 * join first, and the longest go first, so a channel stays one piece and what
 * crosses it is cut round it.
 */
export function disjoint(rects: readonly Rect[]): Rect[] {
	const out: Rect[] = [];
	const long = (r: Rect) => Math.max(r.w, r.d);
	for (const r of merged(rects).sort((a, b) => long(b) - long(a))) {
		const under = out.filter((o) => overlaps(o, r));
		out.push(...(under.length ? subtractRects(rect(r), under) : [rect(r)]));
	}
	return out;
}

/** Joins rectangles that share a whole edge, until none do. */
export function merged(rects: readonly Rect[]): Rect[] {
	const out = rects.map(rect);
	const same = (a: number, b: number) => Math.abs(a - b) < EPS;
	for (let joined = true; joined; ) {
		joined = false;
		for (let i = 0; i < out.length && !joined; i++) {
			for (let j = i + 1; j < out.length && !joined; j++) {
				const a = out[i]!;
				const b = out[j]!;
				const row = same(z0(a), z0(b)) && same(z1(a), z1(b)) && (same(x1(a), x0(b)) || same(x1(b), x0(a)));
				const column = same(x0(a), x0(b)) && same(x1(a), x1(b)) && (same(z1(a), z0(b)) || same(z1(b), z0(a)));
				if (!row && !column) continue;
				const lo = row ? Math.min(x0(a), x0(b)) : Math.min(z0(a), z0(b));
				const hi = row ? Math.max(x1(a), x1(b)) : Math.max(z1(a), z1(b));
				out[i] = row ? { x: (lo + hi) / 2, z: a.z, w: hi - lo, d: a.d } : { x: a.x, z: (lo + hi) / 2, w: a.w, d: hi - lo };
				out.splice(j, 1);
				joined = true;
			}
		}
	}
	return out;
}

/** `pieces` minus everything in `cut`. */
export function without(pieces: readonly Rect[], cut: readonly Rect[]): Rect[] {
	return pieces.flatMap((p) => {
		const under = cut.filter((c) => overlaps(c, p));
		return under.length ? subtractRects(rect(p), under) : [rect(p)];
	});
}

/** Intervals [a, b] left of [from, to] once `cover` is taken out. */
function remaining(from: number, to: number, cover: [number, number][]): [number, number][] {
	let left: [number, number][] = [[from, to]];
	for (const [c0, c1] of cover) {
		left = left.flatMap(([a, b]): [number, number][] => {
			if (c1 <= a + EPS || c0 >= b - EPS) return [[a, b]];
			const out: [number, number][] = [];
			if (c0 > a + EPS) out.push([a, c0]);
			if (c1 < b - EPS) out.push([c1, b]);
			return out;
		});
	}
	return left;
}

/**
 * The stretches of `r`'s edges that meet dry ground: every edge, less where
 * one of `joined` carries the water on past it. In metres along each side
 * from `r`'s centre, as the river kit's `water({ banks })` takes them.
 */
export function openBanks(r: Rect, joined: readonly Rect[]): WaterBank[] {
	const out: WaterBank[] = [];
	const sides = [
		{ side: 'n', at: z0(r), out: -1, ns: true },
		{ side: 's', at: z1(r), out: 1, ns: true },
		{ side: 'w', at: x0(r), out: -1, ns: false },
		{ side: 'e', at: x1(r), out: 1, ns: false },
	] as const;
	for (const s of sides) {
		const cover: [number, number][] = [];
		for (const j of joined) {
			if (j === r) continue;
			// j reaches past this edge on the outside and is level with it.
			const [lo, hi] = s.ns ? [z0(j), z1(j)] : [x0(j), x1(j)];
			const crosses = s.out < 0 ? lo < s.at - EPS && hi >= s.at - EPS : hi > s.at + EPS && lo <= s.at + EPS;
			if (!crosses) continue;
			const [a, b] = s.ns ? [x0(j) - r.x, x1(j) - r.x] : [z0(j) - r.z, z1(j) - r.z];
			cover.push([a, b]);
		}
		const half = (s.ns ? r.w : r.d) / 2;
		for (const [from, to] of remaining(-half, half, cover)) out.push({ side: s.side, from, to });
	}
	return out;
}

export interface BridgeLayout {
	/** The whole bridge, rails included: where the kit piece and the deep water under it go. */
	rect: Rect;
	/** The walkable deck between the rails. */
	deck: Rect;
	along: 'x' | 'z';
	/** Blocks the kit bridge draws itself, so only their colliders are built: every rail (and rail stub), and piers standing in the river where the deck is gone. */
	drawn: Set<string>;
	/** Missing-board bands as [from, to] metres along the deck from its centre, one per gap, plank or stretch of river on it. */
	gaps: [number, number][];
	/** Sound deck to lay in a band beside a hole that doesn't span the deck. */
	fills: Rect[];
	/** What the state says: the bridge chain's condition. */
	condition: BridgeCondition;
	/**
	 * What the kit draws. A fallen state that cuts its own break into the deck (water where the
	 * span was) draws as a broken bridge with that break, so the boards left match the floor left;
	 * without one, the kit's fallen bridge.
	 */
	look: BridgeCondition;
}

const RAIL = /^rail-/;

/**
 * The troll's bridge, if this room has one: a deck between two `rail-` walls in
 * its base state. The bridge stands there in every state (a fallen bridge keeps
 * its abutments), and the state picks its condition.
 */
export function bridgeLayout(base: RoomStateDef, state: RoomStateDef, stateId: RoomStateId): BridgeLayout | null {
	const rails = base.blocks.filter((b) => b.kind === 'wall' && RAIL.test(b.id ?? ''));
	// Placed from the base rails in every state: a fallen state's rail stubs mustn't move the bridge.
	if (rails.length !== 2) return null;
	const [a, b] = rails as [BlockDef, BlockDef];
	const along = a.d >= a.w ? 'z' : 'x';
	const rect: Rect =
		along === 'z'
			? { x: (Math.min(x0(a), x0(b)) + Math.max(x1(a), x1(b))) / 2, z: a.z, w: Math.max(x1(a), x1(b)) - Math.min(x0(a), x0(b)), d: Math.max(a.d, b.d) }
			: { x: a.x, z: (Math.min(z0(a), z0(b)) + Math.max(z1(a), z1(b))) / 2, w: Math.max(a.w, b.w), d: Math.max(z1(a), z1(b)) - Math.min(z0(a), z0(b)) };
	const inner = along === 'z' ? Math.abs(a.x - b.x) - (a.w + b.w) / 2 : Math.abs(a.z - b.z) - (a.d + b.d) / 2;
	const deck: Rect = along === 'z' ? { x: rect.x, z: rect.z, w: inner, d: rect.d } : { x: rect.x, z: rect.z, w: rect.w, d: inner };
	// Gaps, weak planks, and river where a fallen state has taken the deck away.
	const holes = state.blocks.filter((h) => (h.kind === 'gap' || h.kind === 'plank' || h.kind === 'water') && overlaps(h, deck));
	const river = holes.filter((h) => h.kind === 'water');
	const drawn = new Set(
		state.blocks
			.filter((b) => (b.kind === 'wall' && RAIL.test(b.id ?? '')) || (b.kind === 'pillar' && river.some((r) => overlaps(r, b))))
			.map((b) => b.id ?? '')
			.filter(Boolean),
	);
	const band = (h: Rect): [number, number] => (along === 'z' ? [z0(h) - rect.z, z1(h) - rect.z] : [x0(h) - rect.x, x1(h) - rect.x]);
	const gaps = holes.map(band).sort((p, q) => p[0] - q[0]);
	const fills = without(
		gaps.map(([g0, g1]) => (along === 'z' ? { x: deck.x, z: rect.z + (g0 + g1) / 2, w: deck.w, d: g1 - g0 } : { x: rect.x + (g0 + g1) / 2, z: deck.z, w: g1 - g0, d: deck.d })),
		holes,
	).filter((f) => Math.min(f.w, f.d) > 0.2);
	const condition = bridgeCondition(stateId, state);
	// A mended deck is whole: the kit boards over every gap it's given. Should a mended state still
	// have a hole in its deck, draw it broken rather than hide a drop under new boards.
	const look = condition === 'mended' ? (holes.length ? 'broken' : 'mended') : condition === 'fallen' && holes.length ? 'broken' : condition;
	return { rect, deck, along, drawn, gaps: look === 'mended' ? bridgeLayout(base, base, 'base')!.gaps : gaps, fills, condition, look };
}

/**
 * The bridge answers the troll (15-m3-brief, the bridge chain): ruined-bridge's `fallen` state once
 * slain, `mended` once spared or paid. Keyed off the state id; the deeds and tell are fallbacks.
 */
export function bridgeCondition(stateId: RoomStateId, state: RoomStateDef): BridgeCondition {
	if (stateId === 'fallen' || state.deeds?.includes('slain')) return 'fallen';
	if (stateId === 'mended' || state.tell?.kind === 'mended' || state.deeds?.some((d) => d === 'spared' || d === 'paid')) return 'mended';
	return 'broken';
}

export interface MillPose {
	/** Yaw for the kit mill, whose wheel side faces +z. */
	yaw: number;
	/** Mirror across the mill's own x, so the wheel lands on the right of its face. */
	mirror: boolean;
	/** The kit's w and d for this turn. */
	w: number;
	d: number;
}

/**
 * Turn the kit mill so its wheel side faces the room's `mill-wheel` block,
 * mirrored if the wheel sits left of centre on that face. Without a wheel
 * block, the wheel faces the camera.
 */
export function millPose(mill: Rect, wheel: Rect | null): MillPose {
	if (!wheel) return { yaw: 0, mirror: false, w: mill.w, d: mill.d };
	const dx = wheel.x - mill.x;
	const dz = wheel.z - mill.z;
	// Which face: the one the wheel is furthest out past, scaled by the mill's size.
	const yaw = Math.abs(dx) / mill.w > Math.abs(dz) / mill.d ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : dz > 0 ? 0 : Math.PI;
	// The kit's local +x in room space after the turn, and how far along it the wheel is.
	const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
	const side = Math.abs(Math.sin(yaw)) > 0.5;
	return { yaw, mirror: right < 0, w: side ? mill.d : mill.w, d: side ? mill.w : mill.d };
}

/**
 * Whether a footbridge's boards should run along z: when the water it crosses
 * lies north and south of it, the heir walks over it along x.
 */
export function boardsAlongZ(plank: Rect, water: readonly Rect[]): boolean {
	const touches = (w: Rect, side: 'ns' | 'ew') =>
		side === 'ns'
			? x0(w) < x1(plank) - EPS && x0(plank) < x1(w) - EPS && (Math.abs(z1(w) - z0(plank)) < EPS || Math.abs(z0(w) - z1(plank)) < EPS)
			: z0(w) < z1(plank) - EPS && z0(plank) < z1(w) - EPS && (Math.abs(x1(w) - x0(plank)) < EPS || Math.abs(x0(w) - x1(plank)) < EPS);
	const ns = water.some((w) => touches(w, 'ns'));
	const ew = water.some((w) => touches(w, 'ew'));
	return ns && !ew;
}

export type RiverPiece = 'reeds' | 'sandbar' | 'boat' | 'capsized-boat' | 'cairn' | 'troll-cairn' | 'troll-club' | 'campfire' | 'log' | 'post' | 'standing-stone' | 'willow' | 'portcullis';

/**
 * Which river kit piece a solid block's id names, or null for the shared kit. Each rule
 * holds only for the block kinds it's meant for, so an id that happens to start with a
 * kit word never turns into something else: props (`willow-chest`, `reed-pot-1`) never
 * come here, and neither do water, gaps or planks (`mill-pond`, `race-bridge-n`).
 */
export function riverPieceFor(block: Pick<BlockDef, 'kind' | 'id'>): RiverPiece | null {
	const id = block.id ?? '';
	const k = block.kind;
	const is = (...kinds: BlockDef['kind'][]) => kinds.includes(k);
	if (is('rubble', 'tree') && /(^|-)reeds?(-|$)/.test(id)) return 'reeds';
	if (is('rubble', 'platform') && /(^|-)(sand|silt)/.test(id)) return 'sandbar';
	if (is('rubble', 'platform', 'wall') && /(^|-)boat(-|$)/.test(id)) return /capsized|upturned|wreck/.test(id) ? 'capsized-boat' : 'boat';
	if (is('rubble', 'pillar') && /(^|-)cairn(-|$)/.test(id)) return /troll/.test(id) ? 'troll-cairn' : 'cairn';
	if (is('rubble') && /(^|-)club(-|$)/.test(id)) return 'troll-club';
	if (is('rubble') && /(^|-)fire-ring(-|$)/.test(id)) return 'campfire';
	if (is('rubble', 'tree') && /(^|-)fallen-(apple|tree)/.test(id)) return 'log';
	if (is('pillar') && /(^|-)post(-|$)/.test(id)) return 'post';
	if (is('pillar') && /(^|-)stone(-|$)/.test(id)) return 'standing-stone';
	if (is('tree') && /(^|-)willow(-|$)/.test(id)) return 'willow';
	if (is('wall') && id === 'portcullis') return 'portcullis';
	return null;
}
