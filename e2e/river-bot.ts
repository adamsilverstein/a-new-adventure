import { ROOMS } from '../src/systems/world/rooms';
import type { PropKind, RoomDef } from '../src/systems/world/rooms/types';

/**
 * A scripted heir for measuring hits per river room (#289, #34 F3): where it walks (Node side,
 * from the room data) and how it plays (`playRoom`, run in the page against the real game).
 * It is a yardstick, not a player: it walks from the door it came in by to the door that leads
 * on, fights what comes within reach, and never dodges.
 */

/** As world/rooms/river/set-b-walk.ts: what stops a walking heir, and prop footprints (half-sizes). */
const SOLID = new Set(['wall', 'pillar', 'platform', 'rubble', 'tree']);
const PROP_HALF: Partial<Record<PropKind, [number, number]>> = {
	pot: [0.3, 0.3],
	crate: [0.43, 0.43],
	barrel: [0.36, 0.36],
	chest: [0.5, 0.35],
	'hidden-chest': [0.5, 0.35],
	shrine: [0.6, 0.6],
	'cracked-wall': [1.5, 0.3],
	'seal-stone': [0.7, 0.7],
	'toll-post': [0.3, 0.3],
};
/** The heir's radius plus a little, so the bot never scrapes a corner. */
const CLEAR = 0.5;
const CELL = 0.2;
/** A dash covers about 3.4 m (player/tuning.ts: 21 m/s for 0.16 s). */
const DASH = 3.4;
/** Extra cost of a dash in metres walked, so the bot walks round a gap when the way round is short. */
const DASH_COST = 6;
const DIRS: [number, number][] = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1],
	[Math.SQRT1_2, Math.SQRT1_2],
	[Math.SQRT1_2, -Math.SQRT1_2],
	[-Math.SQRT1_2, Math.SQRT1_2],
	[-Math.SQRT1_2, -Math.SQRT1_2],
];

const enum Cell {
	Blocked = 0,
	Open = 1,
	Hole = 2,
}

export interface Point {
	x: number;
	z: number;
}

/** For every floor cell of a room, the next cell on the way to `goal`, and whether that step is a dash. */
export interface Field {
	cell: number;
	nx: number;
	nz: number;
	width: number;
	depth: number;
	/** Next cell index, -1 where the goal can't be reached (or at the goal). */
	next: number[];
	/** 1 where the step to `next` is a dash, along `dashDir`. */
	dash: number[];
	/** Index into DIRS for a dash step. */
	dashDir: number[];
	/** Metres still to go from each cell, to the nearest 0.1 (-1 where there is no way). */
	togo: number[];
	/** 1 for a hole (a gap's inside), where the heir falls. */
	hole: number[];
	goal: Point;
}

/** Where the heir stands just inside a door (world/geometry's arrival point). */
export function arrival(room: RoomDef, doorId: string): Point {
	const door = room.doors.find((d) => d.id === doorId)!;
	const hw = room.size.width / 2 - 1.5;
	const hd = room.size.depth / 2 - 1.5;
	if (door.side === 'north') return { x: door.offset, z: -hd };
	if (door.side === 'south') return { x: door.offset, z: hd };
	if (door.side === 'east') return { x: hw, z: door.offset };
	return { x: -hw, z: door.offset };
}

/** The unit step that walks out through a door. */
export function outward(room: RoomDef, doorId: string): [number, number] {
	const side = room.doors.find((d) => d.id === doorId)!.side;
	return ({ north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] } as const)[side] as [number, number];
}

export function flowField(room: RoomDef, goal: Point, stateId = 'base'): Field {
	const state = room.states[stateId]!;
	const { width, depth } = room.size;
	const nx = Math.round(width / CELL);
	const nz = Math.round(depth / CELL);
	const toX = (i: number) => -width / 2 + (i + 0.5) * CELL;
	const toZ = (j: number) => -depth / 2 + (j + 0.5) * CELL;
	const rects: { x: number; z: number; hw: number; hd: number }[] = [];
	for (const b of state.blocks) if (SOLID.has(b.kind)) rects.push({ x: b.x, z: b.z, hw: b.w / 2 + CLEAR, hd: b.d / 2 + CLEAR });
	for (const p of state.props) {
		const half = PROP_HALF[p.kind];
		if (!half) continue;
		const turned = Math.abs(Math.sin(p.rotation ?? 0)) > 0.5;
		const [hw, hd] = turned ? [half[1], half[0]] : half;
		rects.push({ x: p.x, z: p.z, hw: hw + CLEAR, hd: hd + CLEAR });
	}
	const gaps = state.blocks.filter((b) => b.kind === 'gap');
	const edge = 0.25 + CLEAR;
	const kind = (x: number, z: number): Cell => {
		if (Math.abs(x) >= width / 2 - edge || Math.abs(z) >= depth / 2 - edge) return Cell.Blocked;
		if (rects.some((r) => Math.abs(x - r.x) < r.hw && Math.abs(z - r.z) < r.hd)) return Cell.Blocked;
		// Any part of a gap counts, though the heir only falls 0.3 m in: the bot keeps off the lip.
		return gaps.some((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2) ? Cell.Hole : Cell.Open;
	};
	const n = nx * nz;
	const cells = new Uint8Array(n);
	for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) cells[j * nx + i] = kind(toX(i), toZ(j));
	const at = (x: number, z: number): number => {
		const i = Math.floor((x + width / 2) / CELL);
		const j = Math.floor((z + depth / 2) / CELL);
		return i >= 0 && j >= 0 && i < nx && j < nz ? j * nx + i : -1;
	};
	const open = (c: number) => c >= 0 && cells[c] === Cell.Open;

	// Reverse edges: who can step or dash to each cell.
	const into: { from: number; cost: number; dir: number }[][] = Array.from({ length: n }, () => []);
	for (let c = 0; c < n; c++) {
		if (!open(c)) continue;
		const i = c % nx;
		const j = Math.floor(c / nx);
		for (let d = 0; d < DIRS.length; d++) {
			const [dx, dz] = DIRS[d]!;
			const si = Math.round(dx / (Math.abs(dx) || 1)) * (dx ? 1 : 0);
			const sj = Math.round(dz / (Math.abs(dz) || 1)) * (dz ? 1 : 0);
			const ti = i + si;
			const tj = j + sj;
			if (ti >= 0 && tj >= 0 && ti < nx && tj < nz) {
				const to = tj * nx + ti;
				// No cutting a corner between two cells that aren't both floor.
				if (open(to) && (d < 4 || (open(j * nx + ti) && open(tj * nx + i)))) into[to]!.push({ from: c, cost: CELL * (d < 4 ? 1 : Math.SQRT2), dir: -1 });
			}
			// A dash: over at least one hole, nothing solid on the way, and floor all round where it ends,
			// for the heir a little off the cell's centre or the dash a little long or short.
			const x0 = toX(i);
			const z0 = toZ(j);
			let crossed = false;
			let clear = true;
			for (let s = CELL; s <= DASH + 0.4 && clear; s += CELL / 2) {
				for (const side of [-0.25, 0, 0.25]) {
					const k = at(x0 + dx * s - dz * side, z0 + dz * s + dx * side);
					if (k < 0 || cells[k] === Cell.Blocked) clear = false;
					else if (cells[k] === Cell.Hole) {
						if (s >= DASH - 0.4) clear = false;
						else if (side === 0) crossed = true;
					}
				}
			}
			const land = at(x0 + dx * DASH, z0 + dz * DASH);
			if (clear && crossed && open(land)) into[land]!.push({ from: c, cost: DASH + DASH_COST, dir: d });
		}
	}

	// Dijkstra back from the goal.
	const cost = new Float64Array(n).fill(Infinity);
	const next = new Array<number>(n).fill(-1);
	const dash = new Array<number>(n).fill(0);
	const dashDir = new Array<number>(n).fill(-1);
	let start = at(goal.x, goal.z);
	if (!open(start)) {
		// The nearest floor to the goal.
		let best = Infinity;
		for (let c = 0; c < n; c++) {
			if (!open(c)) continue;
			const dist = Math.hypot(toX(c % nx) - goal.x, toZ(Math.floor(c / nx)) - goal.z);
			if (dist < best) [best, start] = [dist, c];
		}
	}
	cost[start] = 0;
	const heap: [number, number][] = [[0, start]];
	const pop = (): [number, number] => {
		const top = heap[0]!;
		const last = heap.pop()!;
		if (heap.length) {
			heap[0] = last;
			for (let i = 0; ; ) {
				const l = 2 * i + 1;
				const r = l + 1;
				let m = i;
				if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
				if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r;
				if (m === i) break;
				[heap[i], heap[m]] = [heap[m]!, heap[i]!];
				i = m;
			}
		}
		return top;
	};
	const push = (item: [number, number]) => {
		heap.push(item);
		for (let i = heap.length - 1; i > 0; ) {
			const p = (i - 1) >> 1;
			if (heap[p]![0] <= heap[i]![0]) break;
			[heap[i], heap[p]] = [heap[p]!, heap[i]!];
			i = p;
		}
	};
	while (heap.length) {
		const [c0, c] = pop();
		if (c0 > cost[c]!) continue;
		for (const e of into[c]!) {
			const total = c0 + e.cost;
			if (total >= cost[e.from]!) continue;
			cost[e.from] = total;
			next[e.from] = c;
			dash[e.from] = e.dir >= 0 ? 1 : 0;
			dashDir[e.from] = e.dir;
			push([total, e.from]);
		}
	}
	const togo = Array.from(cost, (m) => (Number.isFinite(m) ? Math.round(m * 10) / 10 : -1));
	return { cell: CELL, nx, nz, width, depth, next, dash, dashDir, togo, hole: Array.from(cells, (k) => (k === Cell.Hole ? 1 : 0)), goal: { x: toX(start % nx), z: toZ(Math.floor(start / nx)) } };
}

export interface Leg {
	room: string;
	/** The door the heir comes in by on the way from the forest. */
	entry: string;
	/** The door that leads on towards the bridge; null where the room is the end (the seal). */
	exit: string | null;
}

/**
 * Every room of a region but its guardian's, with the door a first-time heir comes in by (the
 * shortest way from the village) and the door that leads on to the guardian. The room past the
 * guardian ends at its seal. The old ford is entered from the toll house, as it is once the
 * bridge has fallen.
 */
export function legs(area: 'forest' | 'river'): Leg[] {
	const guardianRoom = area === 'river' ? 'ruined-bridge' : 'guardian-glade';
	const sealRoom = area === 'river' ? 'river-seal' : 'seal-stone';
	const open = (room: RoomDef, doorId: string) => !room.states.base!.blockedDoors?.includes(doorId) && !room.doors.find((d) => d.id === doorId)!.openedBy;
	/** room -> the door of that room that leads back towards `from`. */
	const walk = (from: string, within: (room: RoomDef) => boolean): Map<string, string> => {
		const back = new Map<string, string>([[from, '']]);
		const queue = [from];
		while (queue.length) {
			const room = ROOMS[queue.shift()!]!;
			for (const door of room.doors) {
				const to = ROOMS[door.to];
				if (!to || !within(to) || back.has(to.id) || !open(room, door.id) || !open(to, door.toDoor)) continue;
				back.set(to.id, door.toDoor);
				queue.push(to.id);
			}
		}
		return back;
	};
	// Seals are broken on the way: the heir is past the forest by the time they reach the river.
	const fromVillage = walk('village', () => true);
	const fromGuardian = walk(guardianRoom, (room) => room.area === area);
	const out: Leg[] = [];
	for (const room of Object.values(ROOMS)) {
		if (room.area !== area || room.id === guardianRoom) continue;
		if (room.id === 'old-ford') out.push({ room: room.id, entry: 'south', exit: 'north' });
		else if (room.id === sealRoom) out.push({ room: room.id, entry: 'south', exit: null });
		else out.push({ room: room.id, entry: fromVillage.get(room.id)!, exit: fromGuardian.get(room.id) ?? null });
	}
	return out;
}

/** How a scripted heir plays. Times are real seconds: with the game slowed they are shorter in game time. */
export interface Heir {
	id: string;
	/** Stands and looks on walking in, for a time picked in this range. */
	look: [number, number];
	/** From an enemy coming within reach to the first swing, picked in this range each time. */
	reaction: [number, number];
	/** Seconds between swings. */
	swingEvery: number;
	/** No input for this long after a hit. */
	daze: number;
	/** How far the stick is pushed when walking the room, 0-1. */
	pace: number;
	/** Whether it swings at incoming bolts. */
	deflects: boolean;
	/** Seconds from a wind-up nearby to a dash out of its way; none for an heir who never dodges. */
	dodgeAfter?: number;
	/** Seconds from a tank's boat being there to knock off to the dash strike that does it; none for an heir who missed the hint. */
	strikeAfter?: number;
	/** Seconds from a tank's claw going up to a dash out of its ring, once the heir has had time to look; none for one who stands in it. */
	stepsOutAfter?: number;
	/** Hits taken before it gives up on a tank and makes for the way out; none for an heir who fights to the end. */
	leavesAfter?: number;
}

/**
 * Two heirs to bracket a first visit. `new` is someone on their first river run: stops to look,
 * slow to answer, dawdles, hasn't learnt to deflect. `steady` knows the controls: quick, direct,
 * and swings at bolts. Neither dodges, but `new` does with a tank what somebody new does who reads its hint
 * and sees its ring: strikes out of a dash, and gets out from under the claw.
 */
export const HEIRS: Heir[] = [
	{ id: 'new', look: [1, 2], reaction: [0.45, 0.75], swingEvery: 0.4, daze: 0.5, pace: 0.6, deflects: false, strikeAfter: 0.95, stepsOutAfter: 0.6 },
	{ id: 'steady', look: [0, 0.4], reaction: [0.2, 0.3], swingEvery: 0.25, daze: 0, pace: 1, deflects: true },
];

/** A slow beginner, for checking that rising danger (#569) doesn't fall on them: new, and slower still to answer and to swing. */
export const SLOW_HEIR: Heir = { id: 'slow', look: [1, 2], reaction: [0.6, 1], swingEvery: 0.8, daze: 0.5, pace: 0.6, deflects: false };

/**
 * For what mashing costs: one who runs in with the button hammered and never looks up, and one who swings
 * as fast as `steady` but dashes aside from each wind-up.
 */
export const MASHER: Heir = { id: 'masher', look: [0, 0], reaction: [0, 0.05], swingEvery: 0.1, daze: 0, pace: 1, deflects: false };
export const DODGER: Heir = { id: 'dodger', look: [0, 0.4], reaction: [0.2, 0.3], swingEvery: 0.25, daze: 0, pace: 1, deflects: true, dodgeAfter: 0.3 };

/** The same heirs once they have read the hint a tank brings up (#570) and strike out of a dash. Without this they have missed it, and only swing. */
export const learned = (h: Heir): Heir => ({ ...h, id: `${h.id}-strikes`, strikeAfter: h.reaction[1] + 0.2 });

/** The same heirs, having missed the hint and the ring: they only swing. */
export const missed = (h: Heir): Heir => ({ ...h, id: `${h.id}-missed`, strikeAfter: undefined, stepsOutAfter: undefined });

/** The same heirs, having missed the hint, who walk away from a tank once it has hit them twice. */
export const leaver = (h: Heir): Heir => ({ ...missed(h), id: `${h.id}-leaves`, leavesAfter: 2 });

/** What a family has done and found by the time the scripted heir walks in. */
export interface Family {
	id: string;
	seals: string[];
	/** Every find, copies included. */
	finds: string[];
}

/** Families along the way (#569): danger 0, 1, 2 and 3. `first-river` is the least a family can have on reaching the river. */
export const FAMILIES: Family[] = [
	{ id: 'fresh', seals: [], finds: [] },
	{ id: 'first-river', seals: ['seal-stone'], finds: ['founders-gauntlets', 'ember-charm'] },
	{ id: 'middle', seals: ['seal-stone'], finds: ['founders-gauntlets', 'ember-charm', 'ancestor-blade', 'heartwood-acorn', 'fleet-feather'] },
	{ id: 'strong', seals: ['seal-stone', 'river-seal'], finds: ['founders-gauntlets', 'ember-charm', 'ember-charm', 'ancestor-blade', 'ancestor-blade', 'heartwood-acorn', 'fleet-feather', 'kingfisher-feather', 'bridge-iron', 'willow-band', 'reed-whistle'] },
];

export interface BotArgs {
	room: string;
	entry: string;
	/**
	 * The room on the far side of `entry`, entered first so the visit has the `fromRoomId` a real one
	 * has. Entering straight from the village would give every room the home-exit calm (#213).
	 */
	from: string;
	field: Field;
	/** Pots, crates and barrels to smash on the way, each with the field that leads to it. */
	stops: { id: string; x: number; z: number; field: Field }[];
	/** Walk out this way once at the field's goal; null to stop there. */
	out: [number, number] | null;
	seed: number;
	/** Game speed and damage taken, as the Assist settings. */
	gameSpeed: number;
	damageTaken: number;
	heir: Heir;
	/** The family it belongs to; none is a fresh one. */
	family?: Family;
	/** False hands the family's seals and finds over only once the room is built, so it meets the room as authored: the "before" of rising danger. */
	grown?: boolean;
}

export interface BotResult {
	/** Bodies in the room on walking in. */
	foes: number;
	hits: number;
	heartsLost: number;
	died: boolean;
	exited: boolean;
	stuck: boolean;
	falls: number;
	kills: number;
	/** Times it struck out of a dash at a tank, and times that knocked the boat off. */
	strikes: number;
	breaks: number;
	boltsFaced: number;
	deflected: number;
	seconds: number;
	/** Where it ended, for a run that got stuck. */
	at: { x: number; z: number };
	/** telemetry/'s own count for the visit (`rooms[].hitsTaken`, which `river.hitsPerRoom` sums), null if it has none. */
	telemetryHits: number | null;
	/** Game seconds from walking in to the first enemy wind-up within `REACH` of the heir, null if none (#341). */
	firstTellAt: number | null;
	/** Game seconds from walking in to the first hit taken, null if none. */
	firstHitAt: number | null;
}

/** A wind-up this close to the heir is one they have to answer (a rusher's lunge range plus its hit circle, rounded). */
export const REACH = 3;

/**
 * Play one room, in the page. Self-contained: Playwright sends its source to the browser.
 * The game is stepped by hand, so a slow machine changes nothing.
 *
 * The heir it plays: goes round the room's pots, crates and barrels, nearest first, smashing
 * each, then follows the field to the way out, dashing only where a field says a gap needs it,
 * and swinging at whatever stops it walking (a bramble, a log). It fights every enemy on the ground that comes within 9 m: it walks at one it can
 * reach in a straight line, waits for one across a gap, and gives one up after five seconds of
 * getting no nearer. Within 2.6 m it swings, after its reaction time. It dodges only with `dodgeAfter`. With `strikeAfter`, it
 * takes two seconds to read the hint once a tank is up, then strikes out of a dash whenever its boat can be knocked off. If it
 * deflects, it swings at each bolt that would hit, aiming 90 ms before it lands and missing
 * that by up to 150 ms of real time either way: an early swing still swats the bolt, a late
 * one is a hit. With `dodgeAfter`, it dashes square to a wind-up within 4 m, to a side with floor. With `stepsOutAfter`,
 * after the same two seconds, it dashes straight away from a tank whose claw is up, or to a side where there is no room.
 */
export function playRoom(a: BotArgs): BotResult {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const g = window.__game as any;
	const dt: number = g.ctx.time.fixedDt;
	// Every field of a room shares its grid; `f` is the one being followed.
	let f = a.field;
	const dirs: [number, number][] = [
		[1, 0],
		[-1, 0],
		[0, 1],
		[0, -1],
		[Math.SQRT1_2, Math.SQRT1_2],
		[Math.SQRT1_2, -Math.SQRT1_2],
		[-Math.SQRT1_2, Math.SQRT1_2],
		[-Math.SQRT1_2, -Math.SQRT1_2],
	];
	// Mixed first: the generator's own steps leave seeds that are close together, or eleven apart, close together (#734).
	let seed = Math.imul(a.seed ^ (a.seed << 13) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
	const rand = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
	const cellAt = (x: number, z: number) => {
		const i = Math.floor((x + f.width / 2) / f.cell);
		const j = Math.floor((z + f.depth / 2) / f.cell);
		return i >= 0 && j >= 0 && i < f.nx && j < f.nz ? j * f.nx + i : -1;
	};
	const centre = (c: number) => ({ x: -f.width / 2 + ((c % f.nx) + 0.5) * f.cell, z: -f.depth / 2 + (Math.floor(c / f.nx) + 0.5) * f.cell });
	const goalCell = () => cellAt(f.goal.x, f.goal.z);
	const onWay = (c: number) => c >= 0 && (f.next[c]! >= 0 || c === goalCell());
	/** No hole on the straight line to a point. */
	const lineClear = (x0: number, z0: number, x1: number, z1: number) => {
		const len = Math.hypot(x1 - x0, z1 - z0);
		for (let s = 0; s <= len; s += f.cell / 2) {
			const c = cellAt(x0 + ((x1 - x0) * s) / (len || 1), z0 + ((z1 - z0) * s) / (len || 1));
			if (c < 0 || f.hole[c]) return false;
		}
		return true;
	};

	/** The straight line to a point crosses only cells on the field, after the first 0.4 m (the bot itself is off it). */
	const lineOnWay = (x0: number, z0: number, x1: number, z1: number) => {
		const len = Math.hypot(x1 - x0, z1 - z0);
		for (let s = 0.4; s <= len; s += f.cell / 2) if (!onWay(cellAt(x0 + ((x1 - x0) * s) / len, z0 + ((z1 - z0) * s) / len))) return false;
		return true;
	};

	const out: BotResult = { foes: 0, hits: 0, heartsLost: 0, died: false, exited: false, stuck: false, falls: 0, kills: 0, strikes: 0, breaks: 0, boltsFaced: 0, deflected: 0, seconds: 0, at: { x: 0, z: 0 }, telemetryHits: null, firstTellAt: null, firstHitAt: null };
	// Steps taken so far, for the first tell and hit; set before the listeners can fire.
	let steps = 0;
	let dodgeAt = Infinity;
	let dodgeFrom = { x: 0, z: 0 };
	g.do('setSettings', { gameSpeed: a.gameSpeed, damageTaken: a.damageTaken });
	g.ctx.time.speed = 0;
	const bus = g.ctx.bus;
	const offs = [
		bus.on('player:damaged', (p: { amount: number }) => {
			out.firstHitAt ??= Math.round(steps * dt * 100) / 100;
			out.hits++;
			out.heartsLost += p.amount;
		}),
		bus.on('player:died', () => (out.died = true)),
		bus.on('projectile:deflected', () => out.deflected++),
		bus.on('enemy:died', () => out.kills++),
		bus.on('enemy:armour-broken', () => out.breaks++),
		bus.on('player:attack', (p: { dashStrike?: true }) => p.dashStrike && out.strikes++),
		bus.on('enemy:telegraph', (p: { position: { x: number; z: number } }) => {
			const at = g.playerPosition as { x: number; z: number };
			// Playwright sends only playRoom's source, so the module's REACH is spelled out here.
			if (out.firstTellAt === null && Math.hypot(p.position.x - at.x, p.position.z - at.z) <= 3) out.firstTellAt = Math.round(steps * dt * 100) / 100;
			if (a.heir.dodgeAfter !== undefined && Math.hypot(p.position.x - at.x, p.position.z - at.z) <= 4) {
				dodgeAt = steps + Math.round((a.heir.dodgeAfter * a.gameSpeed) / dt);
				dodgeFrom = { x: p.position.x, z: p.position.z };
			}
		}),
	];
	const grow = () => {
		if (!a.family) return;
		for (const itemId of a.family.finds) bus.emit('item:granted', { itemId, source: 'chest' });
		g.ctx.kingdom.update((s: { seals: Record<string, object> }) => {
			for (const id of a.family!.seals) s.seals[id] = { broken: true, generation: 1, heirName: 'A', outcome: 'spared' };
		});
	};
	if (a.grown !== false) grow();
	g.do('enterRoom', a.from);
	g.do('enterRoom', a.room, a.entry);
	if (a.grown === false) grow();
	out.foes = (g.enemies as { id: string }[]).length;
	const fallsBefore: number = g.world.falls;

	const h = a.heir;
	/** Real seconds to game steps. */
	const toSteps = (seconds: number) => Math.round((seconds * a.gameSpeed) / dt);
	const between = ([min, max]: [number, number]) => min + rand() * (max - min);
	let reaction = toSteps(between(h.reaction));
	const swingEvery = Math.max(2, toSteps(h.swingEvery));
	let idleUntil = toSteps(between(h.look));
	let hitsSeen = 0;
	const limit = Math.round(120 / dt);
	let engagedAt: number | null = null;
	let nextSwing = 0;
	let attackDown = false;
	let dashDown = false;
	let dashing = 0;
	let dashMove: [number, number] = [0, 0];
	/** For a dash strike: when the tank got up, since when its boat has been there to knock off, and the step to attack on. */
	let tankUp: number | null = null;
	let openSince: number | null = null;
	let strikeAt = -1;
	/** Since when a tank's claw has been up; Infinity once the heir has answered it. */
	let clawUp: number | null = null;
	let leaving = false;
	/** Steps it has stood about for no reason. */
	let idle = 0;
	let mark = { x: NaN, z: NaN, at: 0, strikes: 0 };
	/** Per bolt: the time before impact at which the bot will swing (game seconds), or null to leave it. */
	const bolts = new Map<string, number | null>();
	/** Per enemy: the nearest the bot has got to it, and when it last got nearer. */
	const chase = new Map<string, { best: number; at: number }>();
	const ignored = new Set<string>();
	/** Tanks an heir who has had enough of them leaves for good, however near they come. */
	const left = new Set<string>();
	const stops = [...a.stops];
	let stop: (typeof stops)[number] | null = null;
	let stopSwings = 0;
	let stopAt = 0;
	/** Where the bot was a second ago, to notice it is walking into something. */
	let last = { x: NaN, z: NaN, at: 0, blocked: false };

	while (steps < limit && !out.died) {
		if (g.currentRoom !== a.room) {
			out.exited = true;
			break;
		}
		out.falls = g.world.falls - fallsBefore;
		const pos = g.playerPosition as { x: number; z: number };
		if (attackDown) g.press('attack', false);
		if (dashDown) g.press('dash', false);
		attackDown = dashDown = false;
		let move: [number, number] = [0, 0];
		let swing = false;
		if (out.hits > hitsSeen) {
			hitsSeen = out.hits;
			idleUntil = Math.max(idleUntil, steps + toSteps(h.daze));
		}

		// A bolt about to land.
		let boltAim: [number, number] | null = null;
		for (const p of g.projectiles as { id: string; x: number; z: number; vx: number; vz: number; deflected: boolean }[]) {
			if (p.deflected) continue;
			const speed2 = p.vx * p.vx + p.vz * p.vz;
			if (!speed2) continue;
			const t = ((pos.x - p.x) * p.vx + (pos.z - p.z) * p.vz) / speed2;
			const miss = Math.hypot(pos.x - (p.x + p.vx * t), pos.z - (p.z + p.vz * t));
			if (t <= 0 || miss > 0.8 || t > 0.6) continue;
			if (!bolts.has(p.id)) {
				out.boltsFaced++;
				bolts.set(p.id, h.deflects ? 0.09 + (rand() * 2 - 1) * 0.15 * a.gameSpeed : null);
			}
			const when = bolts.get(p.id);
			// Time to the heir's edge, not their centre.
			const lands = t - 0.7 / Math.sqrt(speed2);
			if (when !== null && when !== undefined && lands <= when) {
				const len = Math.hypot(p.x - pos.x, p.z - pos.z) || 1;
				boltAim = [(p.x - pos.x) / len, (p.z - pos.z) / len];
				bolts.set(p.id, null);
			}
		}

		if (h.leavesAfter !== undefined && out.hits >= h.leavesAfter)
			for (const e of g.enemies as { id: string; kind: string }[])
				if (e.kind === 'tank' && !left.has(e.id)) {
					left.add(e.id);
					ignored.add(e.id);
					// Straight for the door: no more pots.
					stops.length = 0;
					stop = null;
				}

		// The nearest enemy on the ground that the bot hasn't given up on.
		let foe: { id: string; x: number; z: number } | null = null;
		let foeDist = Infinity;
		const consider = (id: string, x: number, z: number) => {
			const d = Math.hypot(x - pos.x, z - pos.z);
			// One it couldn't get at counts again once it is in reach with nothing between them.
			if (d < 2.6 && ignored.has(id) && !left.has(id) && lineClear(pos.x, pos.z, x, z)) {
				ignored.delete(id);
				chase.set(id, { best: d, at: steps });
			}
			if (d < foeDist && !ignored.has(id)) [foe, foeDist] = [{ id, x, z }, d];
		};
		for (const e of g.enemies as { id: string; x: number; z: number; health: number; perch: boolean }[]) if (e.health > 0 && !e.perch) consider(e.id, e.x, e.z);
		for (const s of (g.swarms ?? []) as { id: string; x: number; z: number; alive: number }[]) if (s.alive > 0) consider(s.id, s.x, s.z);
		const target = foe as { id: string; x: number; z: number } | null;
		if (target && foeDist < 9) {
			// Five seconds without getting any nearer to it (it keeps its distance, or water lies between): leave it.
			const seen = chase.get(target.id) ?? { best: Infinity, at: steps };
			if (foeDist < seen.best - 0.5 || foeDist < 2.6) chase.set(target.id, { best: Math.min(seen.best, foeDist), at: steps });
			else if (steps - seen.at > Math.round(5 / dt)) ignored.add(target.id);
			else chase.set(target.id, seen);
		}

		// Out of the way of a wind-up, square to it, to whichever side has floor.
		if (steps >= dodgeAt && dashing === 0) {
			dodgeAt = Infinity;
			const l = Math.hypot(pos.x - dodgeFrom.x, pos.z - dodgeFrom.z) || 1;
			const side: [number, number] = [-(pos.z - dodgeFrom.z) / l, (pos.x - dodgeFrom.x) / l];
			const way = [1, -1].find((k) => lineClear(pos.x, pos.z, pos.x + side[0] * 3.4 * k, pos.z + side[1] * 3.4 * k));
			if (way) {
				dashMove = [side[0] * way, side[1] * way];
				g.press('dash');
				dashDown = true;
				dashing = Math.round(0.2 / dt);
			}
		}

		if (h.stepsOutAfter !== undefined) {
			const tank = (g.enemies as { kind: string; state: string; x: number; z: number }[]).find((e) => e.kind === 'tank');
			if (tank && tank.state !== 'idle' && tank.state !== 'spawning') tankUp ??= steps;
			clawUp = tank?.state === 'telegraph' ? (clawUp ?? steps) : null;
			const away = tank ? Math.hypot(tank.x - pos.x, tank.z - pos.z) : Infinity;
			if (tank && clawUp !== null && steps - clawUp >= toSteps(h.stepsOutAfter) && steps - tankUp! >= toSteps(2) && steps >= idleUntil && dashing === 0 && away < 4) {
				clawUp = Infinity;
				const back: [number, number] = [(pos.x - tank.x) / (away || 1), (pos.z - tank.z) / (away || 1)];
				const way = ([back, [-back[1], back[0]], [back[1], -back[0]]] as [number, number][]).find(([x, z]) => lineOnWay(pos.x, pos.z, pos.x + x * 3.4, pos.z + z * 3.4) && lineClear(pos.x, pos.z, pos.x + x * 3.4, pos.z + z * 3.4));
				if (way) {
					dashMove = way;
					g.press('dash');
					dashDown = true;
					dashing = Math.round(0.2 / dt);
				}
			}
		}

		/** Once they know the boat turns a sword, they keep off it and wait to strike. */
		let boatOn: string | null = null;
		if (h.strikeAfter !== undefined && dashing === 0) {
			const tank = (g.enemies as { id: string; kind: string; state: string; x: number; z: number; armoured?: boolean; braced?: boolean }[]).find((e) => e.kind === 'tank');
			if (tank && tank.state !== 'idle' && tank.state !== 'spawning') tankUp ??= steps;
			const away = tank ? Math.hypot(tank.x - pos.x, tank.z - pos.z) : Infinity;
			const there = tank !== undefined && tankUp !== null && steps - tankUp >= toSteps(2) && tank.armoured === true && !tank.braced && away < 4;
			if (tank?.armoured && tankUp !== null && steps - tankUp >= toSteps(2)) boatOn = tank.id;
			openSince = there ? (openSince ?? steps) : null;
			if (tank && openSince !== null && steps - openSince >= toSteps(h.strikeAfter) && steps >= idleUntil && lineClear(pos.x, pos.z, tank.x, tank.z)) {
				dashMove = [(tank.x - pos.x) / (away || 1), (tank.z - pos.z) / (away || 1)];
				g.press('dash');
				dashDown = true;
				dashing = Math.round(0.2 / dt);
				strikeAt = steps + Math.round(0.07 / dt);
				openSince = null;
			}
		}

		if (dashing > 0) {
			dashing--;
			move = dashMove;
			if (steps === strikeAt) swing = true;
		} else if (steps < idleUntil) {
			// Looking about, or reeling from a hit.
		} else if (boltAim) {
			move = boltAim;
			swing = true;
		} else if (target && foeDist < 9 && !ignored.has(target.id)) {
			const dir: [number, number] = [(target.x - pos.x) / (foeDist || 1), (target.z - pos.z) / (foeDist || 1)];
			g.ctx.entities.player.facing.set(dir[0], 0, dir[1]);
			// Go to it, unless a gap lies between: then stand and let it come.
			if (foeDist > 1.3 && lineClear(pos.x, pos.z, target.x, target.z)) move = dir;
			if (foeDist < 2.6) {
				engagedAt ??= steps;
				if (steps - engagedAt >= reaction && steps >= nextSwing && target.id !== boatOn) {
					swing = true;
					nextSwing = steps + swingEvery;
					if (move[0] === 0 && move[1] === 0) move = [dir[0] * 0.01, dir[1] * 0.01];
				}
			} else if (engagedAt !== null) {
				engagedAt = null;
				reaction = toSteps(between(h.reaction));
			}
		} else {
			engagedAt = null;
			if (!stop && stops.length) {
				// The nearest pot left.
				let nearest = 0;
				for (let i = 1; i < stops.length; i++) if (Math.hypot(stops[i]!.x - pos.x, stops[i]!.z - pos.z) < Math.hypot(stops[nearest]!.x - pos.x, stops[nearest]!.z - pos.z)) nearest = i;
				stop = stops.splice(nearest, 1)[0]!;
				stopSwings = 0;
				stopAt = steps;
			}
			// Fifteen seconds without reaching a pot: leave it.
			if (stop && steps - stopAt > Math.round(15 / dt)) stop = null;
			f = stop ? stop.field : a.field;
			const atGoal = Math.hypot(pos.x - f.goal.x, pos.z - f.goal.z) < 0.35;
			// Fought its way back into the room since: it has to find the door again.
			if (leaving && Math.hypot(pos.x - f.goal.x, pos.z - f.goal.z) > 2.5) leaving = false;
			let c = cellAt(pos.x, pos.z);
			if (stop && atGoal) {
				// Beside the pot: up to three swings at it, then on.
				const len = Math.hypot(stop.x - pos.x, stop.z - pos.z) || 1;
				const dir: [number, number] = [(stop.x - pos.x) / len, (stop.z - pos.z) / len];
				g.ctx.entities.player.facing.set(dir[0], 0, dir[1]);
				move = [dir[0] * 0.01, dir[1] * 0.01];
				if (steps >= nextSwing) {
					swing = true;
					nextSwing = steps + swingEvery;
					if (++stopSwings >= 3) stop = null;
				}
			} else if (leaving || (a.out && atGoal)) {
				leaving = true;
				move = a.out!;
			} else if (!a.out && atGoal) {
				out.exited = true;
				break;
			} else {
				if (!onWay(c)) {
					// Off the field (shoved against something, or back from a fall): join it again at the cell
					// nearby that leaves the least still to walk, so the bot never turns back to rejoin.
					let best = Infinity;
					let near = -1;
					let closest = Infinity;
					let any = -1;
					const r = Math.ceil(2 / f.cell);
					const ci = Math.floor((pos.x + f.width / 2) / f.cell);
					const cj = Math.floor((pos.z + f.depth / 2) / f.cell);
					for (let j = Math.max(0, cj - r); j <= Math.min(f.nz - 1, cj + r); j++) {
						for (let i = Math.max(0, ci - r); i <= Math.min(f.nx - 1, ci + r); i++) {
							const k = j * f.nx + i;
							if (!onWay(k)) continue;
							const p = centre(k);
							const total = Math.hypot(p.x - pos.x, p.z - pos.z) * 1.5 + f.togo[k]!;
							const d = Math.hypot(p.x - pos.x, p.z - pos.z);
							if (d < closest) [closest, any] = [d, k];
							if (total < best && lineOnWay(pos.x, pos.z, p.x, p.z)) [best, near] = [total, k];
						}
					}
					// On the spot of a pot it has smashed the field still holds the pot, and no line is clear: out by the shortest way.
					if (near < 0) near = any;
					if (near >= 0) {
						const p = centre(near);
						const len = Math.hypot(p.x - pos.x, p.z - pos.z) || 1;
						move = [(p.x - pos.x) / len, (p.z - pos.z) / len];
					}
					c = -1;
				}
				if (c >= 0 && f.dash[c]) {
					const here = centre(c);
					const off = Math.hypot(here.x - pos.x, here.z - pos.z);
					if (off > 0.15) move = [((here.x - pos.x) / off) * 0.5, ((here.z - pos.z) / off) * 0.5];
					else {
						dashMove = dirs[f.dashDir[c]!]!;
						move = dashMove;
						g.press('dash');
						dashDown = true;
						dashing = Math.round(0.2 / dt);
					}
				} else if (c >= 0) {
					// Aim a few cells ahead, stopping short of a dash.
					let ahead = c;
					for (let i = 0; i < 4 && f.next[ahead]! >= 0 && !f.dash[ahead]; i++) ahead = f.next[ahead]!;
					const p = ahead === goalCell() ? f.goal : centre(ahead);
					const len = Math.hypot(p.x - pos.x, p.z - pos.z);
					if (len > 0.01) move = [((p.x - pos.x) / len) * h.pace, ((p.z - pos.z) / len) * h.pace];
					// Slow down to line up with a take-off cell.
					if (f.dash[ahead] && len < 0.6 && len > 0.01) move = [((p.x - pos.x) / len) * 0.5, ((p.z - pos.z) / len) * 0.5];
				}
			}
		}

		// Walking but not moving: something breakable is in the way. Swing at it, as anyone would.
		if (steps - last.at >= Math.round(1 / dt)) {
			last = { x: pos.x, z: pos.z, at: steps, blocked: Math.hypot(pos.x - last.x, pos.z - last.z) < 0.15 };
		}
		const walking = Math.hypot(move[0], move[1]) > 0.1;
		if (last.blocked && walking && !swing && steps >= nextSwing && steps >= idleUntil) {
			swing = true;
			nextSwing = steps + swingEvery;
		}

		// Standing about with no reason to, in reach of an enemy that is up, says something about the bot and not the room (#734).
		const waits = steps < idleUntil || dashing > 0 || (target !== null && foeDist < 9 && !ignored.has(target.id));
		const awake = (g.enemies as { health: number; state: string }[]).some((e) => e.health > 0 && e.state !== 'idle' && e.state !== 'spawning');
		idle = awake && !waits && !swing && move[0] === 0 && move[1] === 0 ? idle + 1 : 0;
		if (idle * dt > 2 * a.gameSpeed) throw new Error(`the scripted heir stood idle in ${a.room} at ${pos.x.toFixed(1)}, ${pos.z.toFixed(1)} (seed ${a.seed}, ${h.id})`);

		g.move(move[0], move[1]);
		if (swing) {
			g.press('attack');
			attackDown = true;
		}
		// A frozen step is one real frame at any game speed; a played one takes longer when the game is slowed.
		const frames = g.ctx.time.inHitStop ? 1 : 1 / a.gameSpeed;
		g.step(1);
		g.do('refillPauses', frames);
		steps++;

		// Three seconds without going anywhere or fighting anything: give up.
		if (steps - mark.at >= Math.round(3 / dt)) {
			const now = g.playerPosition as { x: number; z: number };
			const still = Math.hypot(now.x - mark.x, now.z - mark.z) < 0.3 && engagedAt === null && !(target && foeDist < 9 && !ignored.has(target.id));
			mark = { x: now.x, z: now.z, at: steps, strikes: still ? mark.strikes + 1 : 0 };
			if (mark.strikes >= 3) {
				out.stuck = true;
				break;
			}
		}
	}
	g.move(0, 0);
	if (attackDown) g.press('attack', false);
	if (dashDown) g.press('dash', false);
	g.step(2);
	for (const off of offs) off();
	out.seconds = Math.round(steps * dt * 10) / 10;
	const end = g.playerPosition as { x: number; z: number };
	out.at = { x: Math.round(end.x * 10) / 10, z: Math.round(end.z * 10) / 10 };
	// Close the visit if the heir is still in the room, then read telemetry/'s record of it.
	if (g.currentRoom === a.room && !out.died) g.do('enterRoom', 'village');
	const visits = (g.telemetry?.sessions?.at(-1)?.runs?.at(-1)?.rooms ?? []) as { roomId: string; hitsTaken: number }[];
	out.telemetryHits = visits.find((v) => v.roomId === a.room)?.hitsTaken ?? null;
	return out;
}
