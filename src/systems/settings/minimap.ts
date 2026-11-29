import type { MapRoom } from './mapgrid';

/** Real seconds the minimap stays up after entering a room, before it fades. */
export const MINIMAP_SECONDS = 2;
/** Rows and columns of the kingdom shown around the heir's room, so a long forest never fills the screen. */
export const MINIMAP_REACH = { x: 2, y: 3 };
/**
 * The minimap's box (#245): the top band of the screen, clear of the toast
 * column and the spell glyph at the bottom. Shares of the overlay's size.
 */
export const MINIMAP_MAX_SHARE = { width: 0.3, height: 0.45 };
/**
 * Most of the screen the rooms themselves may cover (#339). The band above
 * keeps the minimap off the toasts and the spell glyph; this keeps it a
 * glance in the corner once the river is known too, so it never covers a
 * room's own tells. Past it the rooms shrink, then show fewer rows.
 */
export const MINIMAP_ROOMS_SHARE = { width: 0.14, height: 0.19 };

/**
 * The px the rooms may fill on an overlay of `screen` size with font size
 * `em`: the band (#245), less the box's 4em offset and padding, and never
 * more than MINIMAP_ROOMS_SHARE.
 */
export function minimapRoom(screen: { width: number; height: number }, em: number): { width: number; height: number } {
	return {
		width: Math.min(screen.width * MINIMAP_MAX_SHARE.width - em, screen.width * MINIMAP_ROOMS_SHARE.width),
		height: Math.min(screen.height * MINIMAP_MAX_SHARE.height - 5 * em, screen.height * MINIMAP_ROOMS_SHARE.height),
	};
}

/** Smallest scale before the minimap shows fewer rows instead of shrinking further. */
export const MINIMAP_MIN_SCALE = 0.5;
/**
 * The floor with one row either side of the heir (#247). Dropping those rows
 * hides the rooms north and south, often the changed one the map is for, so
 * they get to shrink further first.
 */
export const MINIMAP_NEIGHBOUR_MIN_SCALE = 0.4;

/** Below this the rooms are too small to read, so the minimap hides rather than draw specks (#251). */
export const MINIMAP_UNREADABLE_SCALE = 0.2;

/** The scale floor for a minimap showing `reach` rows either side of the heir. */
export const minimapFloor = (reach: number): number => (reach === 1 ? MINIMAP_NEIGHBOUR_MIN_SCALE : MINIMAP_MIN_SCALE);

/**
 * How far to scale a minimap of `natural` size (at scale 1) to fit `room`.
 * Never above 1; `fits` is false when it would go below `floor`.
 */
export function minimapScale(
	natural: { width: number; height: number },
	room: { width: number; height: number },
	floor = MINIMAP_MIN_SCALE,
): { scale: number; fits: boolean } {
	if (natural.width <= 0 || natural.height <= 0) return { scale: 1, fits: true };
	const scale = Math.min(1, room.width / natural.width, room.height / natural.height);
	return scale >= floor ? { scale, fits: true } : { scale: Math.max(scale, 0), fits: false };
}

export interface MinimapCell {
	roomId: string;
	/** Grid column and row, 1-based, inside the window. */
	col: number;
	row: number;
	current: boolean;
	/** Changed at the last death handoff: what the heir should go and look at. */
	fresh: boolean;
	links: MapRoom['links'];
	/** Ways not yet taken, and whether the next seal is here (#437). */
	ways: MapRoom['ways'];
	goal: boolean;
}

/**
 * The cells to draw (#193): known rooms within MINIMAP_REACH of the heir's
 * room (`reachY` rows up and down, out to the nearest fresh room each side), placed
 * on the map screen's grid. `generation` is the living heir's;
 * a room changed in it changed at the last life's end.
 */
/** How far past `reachY` the rows stretch toward fresh rooms: both sides, the nearer side only, or not at all. */
export type MinimapStretch = 'both' | 'near' | 'none';

const isFresh = (r: MapRoom, generation: number) => r.stateLabel !== null && r.changedInGeneration === generation;

/** Known rooms in the full window around the heir (MINIMAP_REACH), with the heir's room. */
function inWindow(known: MapRoom[]): { here: MapRoom; rooms: MapRoom[] } | null {
	const here = known.find((r) => r.current);
	if (!here) return null;
	return { here, rooms: known.filter((r) => Math.abs(r.cell.x - here.cell.x) <= MINIMAP_REACH.x && Math.abs(r.cell.y - here.cell.y) <= MINIMAP_REACH.y) };
}

export function minimapCells(known: MapRoom[], generation: number, reachY = MINIMAP_REACH.y, stretch: MinimapStretch = 'both'): MinimapCell[] {
	const window = inWindow(known);
	if (!window) return [];
	const { here, rooms: inColumns } = window;
	// Rows kept on each side: `reachY`, stretched to the nearest fresh room on that side the full window
	// would show (#250), as far as `stretch` allows (the fit picks it, #251). The rows between stay too,
	// so the grid keeps its true distances.
	const nearestFresh = (side: -1 | 1) => {
		const dys = inColumns.filter((r) => isFresh(r, generation)).map((r) => (r.cell.y - here.cell.y) * side).filter((d) => d > 0);
		return dys.length ? Math.min(...dys) : 0;
	};
	let freshUp = nearestFresh(-1);
	let freshDown = nearestFresh(1);
	if (stretch === 'none') freshUp = freshDown = 0;
	else if (stretch === 'near' && freshUp && freshDown) {
		// Keep the closer side (north on a tie), drop the other.
		if (freshUp <= freshDown) freshDown = 0;
		else freshUp = 0;
	}
	const up = Math.max(reachY, freshUp);
	const down = Math.max(reachY, freshDown);
	const near = inColumns.filter((r) => r.cell.y >= here.cell.y - up && r.cell.y <= here.cell.y + down);
	const minX = Math.min(...near.map((r) => r.cell.x));
	const minY = Math.min(...near.map((r) => r.cell.y));
	return near.map((r) => ({
		roomId: r.roomId,
		col: r.cell.x - minX + 1,
		row: r.cell.y - minY + 1,
		current: r.current,
		fresh: isFresh(r, generation),
		links: r.links,
		ways: r.ways,
		goal: r.goal,
	}));
}

/** Sides with a fresh room in the full window that `cells` leaves out, for the edge markers (#251). */
export function missedFresh(known: MapRoom[], generation: number, cells: MinimapCell[]): { north: boolean; south: boolean } {
	const window = inWindow(known);
	const shown = new Set(cells.map((c) => c.roomId));
	const out = { north: false, south: false };
	if (!window) return out;
	for (const r of window.rooms) {
		if (!isFresh(r, generation) || shown.has(r.roomId)) continue;
		if (r.cell.y < window.here.cell.y) out.north = true;
		else if (r.cell.y > window.here.cell.y) out.south = true;
	}
	return out;
}

/** A side of the minimap's box. */
export type MinimapSide = 'north' | 'south' | 'east' | 'west';

/** The room that carries the goal mark: the seal's own, or the one with the way towards it. */
const hasGoal = (r: Pick<MapRoom, 'goal' | 'ways'>) => r.goal || r.ways.some((w) => w.goal);

/**
 * The side of the box to mark when the room with the goal mark is known but
 * not among `cells` (#437): north or south when it lies past the rows shown,
 * else east or west. Null when it is on the map, or there is no mark.
 */
export function missedGoal(known: MapRoom[], cells: MinimapCell[]): MinimapSide | null {
	const here = known.find((r) => r.current);
	const marked = known.find(hasGoal);
	if (!here || !marked || !cells.length || cells.some((c) => c.roomId === marked.roomId)) return null;
	const shown = new Set(cells.map((c) => c.roomId));
	const rows = known.filter((r) => shown.has(r.roomId)).map((r) => r.cell.y);
	if (marked.cell.y < Math.min(...rows)) return 'north';
	if (marked.cell.y > Math.max(...rows)) return 'south';
	return marked.cell.x < here.cell.x ? 'west' : 'east';
}

/**
 * A glanceable map of the kingdom (#193), top right under the generation.
 * Fades in on entering a room and out after MINIMAP_SECONDS, or stays when
 * the `minimap` setting is on. Hidden during cinematics, between lives and
 * while the menu is open (the Map tab is there).
 */
export class Minimap {
	readonly root = document.createElement('div');
	private readonly grid = document.createElement('div');
	private left = 0;
	private always = false;
	/** Reasons it must stay hidden: 'cinematic', 'dead', 'paused', 'fit' (no room to draw it). */
	private readonly blocked = new Set<string>();

	constructor() {
		this.root.className = 'minimap';
		this.root.id = 'minimap';
		// Decorative for screen readers: the Map tab carries the same facts as text.
		this.root.setAttribute('aria-hidden', 'true');
		this.root.style.pointerEvents = 'none';
		this.grid.className = 'minimap-grid';
		this.root.append(this.grid);
		this.sync();
	}

	/**
	 * Draw `cells`; `missed` puts a small arrow on the box's top or bottom edge toward a fresh room left out,
	 * and `goal` a star on the edge toward a goal mark left out.
	 */
	render(cells: MinimapCell[], missed = { north: false, south: false }, goal: MinimapSide | null = null): void {
		for (const side of ['north', 'south'] as const) {
			let edge = this.root.querySelector<HTMLElement>(`.minimap-edge-${side}`);
			if (!edge) {
				edge = document.createElement('span');
				edge.className = `minimap-edge minimap-edge-${side}`;
				this.root.append(edge);
			}
			edge.hidden = !missed[side];
		}
		let star = this.root.querySelector<HTMLElement>('.minimap-goal-edge');
		if (!star) {
			star = document.createElement('span');
			star.className = 'minimap-goal-edge';
			this.root.append(star);
		}
		star.hidden = !goal;
		if (goal) star.dataset.side = goal;
		else delete star.dataset.side;
		this.grid.replaceChildren(
			...cells.map((c) => {
				const cell = document.createElement('span');
				cell.className = 'minimap-room';
				cell.dataset.room = c.roomId;
				cell.style.gridColumn = String(c.col);
				cell.style.gridRow = String(c.row);
				if (c.current) cell.dataset.current = 'true';
				if (c.fresh) cell.dataset.fresh = 'true';
				if (c.goal) cell.dataset.goal = 'true';
				for (const side of c.links) {
					const link = document.createElement('span');
					link.className = `minimap-link minimap-link-${side}`;
					cell.append(link);
				}
				for (const way of c.ways) {
					const stub = document.createElement('span');
					stub.className = `minimap-way minimap-way-${way.side}`;
					stub.dataset.side = way.side;
					if (way.shift) stub.dataset.shift = String(way.shift);
					if (way.goal) stub.dataset.goal = 'true';
					cell.append(stub);
				}
				return cell;
			}),
		);
	}

	/** Scale the rooms (sized in em), 1 = natural size. The box's place and padding stay put under the generation. */
	setScale(scale: number): void {
		this.grid.style.fontSize = scale === 1 ? '' : `${scale}em`;
	}

	/** The rooms' size at scale 1, from layout (it lays out while faded, so this works hidden too). */
	naturalSize(): { width: number; height: number } {
		const prev = this.grid.style.fontSize;
		this.grid.style.fontSize = '';
		const r = this.grid.getBoundingClientRect();
		this.grid.style.fontSize = prev;
		return { width: r.width, height: r.height };
	}

	/** Entered a room: show for MINIMAP_SECONDS. */
	flash(): void {
		this.left = MINIMAP_SECONDS;
		this.sync();
	}

	setAlways(on: boolean): void {
		this.always = on;
		this.sync();
	}

	block(reason: string, on: boolean): void {
		if (on) this.blocked.add(reason);
		else this.blocked.delete(reason);
		this.sync();
	}

	/** Count the flash down in real seconds; it doesn't run while blocked, and a hitch counts at most 0.1 s. */
	update(realDt: number): void {
		if (this.left <= 0 || this.blocked.size) return;
		this.left -= Math.min(realDt, 0.1);
		if (this.left <= 0) this.sync();
	}

	get visible(): boolean {
		return this.blocked.size === 0 && (this.always || this.left > 0);
	}

	private sync(): void {
		this.root.dataset.visible = String(this.visible);
		// hud/'s speech bubbles keep under it while it shows (#339).
		this.root.dataset.keepClear = String(this.visible);
	}
}
