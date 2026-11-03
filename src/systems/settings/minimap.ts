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
/** Smallest scale before the minimap shows fewer rows instead of shrinking further. */
export const MINIMAP_MIN_SCALE = 0.5;
/**
 * The floor with one row either side of the heir (#247). Dropping those rows
 * hides the rooms north and south, often the changed one the map is for, so
 * they get to shrink further first.
 */
export const MINIMAP_NEIGHBOUR_MIN_SCALE = 0.4;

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
}

/**
 * The cells to draw (#193): known rooms within MINIMAP_REACH of the heir's
 * room (`reachY` rows up and down, out to the nearest fresh room each side), placed
 * on the map screen's grid. `generation` is the living heir's;
 * a room changed in it changed at the last life's end.
 */
export function minimapCells(known: MapRoom[], generation: number, reachY = MINIMAP_REACH.y): MinimapCell[] {
	const here = known.find((r) => r.current);
	if (!here) return [];
	const isFresh = (r: MapRoom) => r.stateLabel !== null && r.changedInGeneration === generation;
	const inColumns = known.filter((r) => Math.abs(r.cell.x - here.cell.x) <= MINIMAP_REACH.x && Math.abs(r.cell.y - here.cell.y) <= MINIMAP_REACH.y);
	// Rows kept on each side: `reachY`, stretched to the nearest fresh room on that side the full window
	// would show (#250). The rows between stay too, so the grid keeps its true distances.
	const nearestFresh = (side: -1 | 1) => {
		const dys = inColumns.filter(isFresh).map((r) => (r.cell.y - here.cell.y) * side).filter((d) => d > 0);
		return dys.length ? Math.min(...dys) : 0;
	};
	const up = Math.max(reachY, nearestFresh(-1));
	const down = Math.max(reachY, nearestFresh(1));
	const near = inColumns.filter((r) => r.cell.y >= here.cell.y - up && r.cell.y <= here.cell.y + down);
	const minX = Math.min(...near.map((r) => r.cell.x));
	const minY = Math.min(...near.map((r) => r.cell.y));
	return near.map((r) => ({
		roomId: r.roomId,
		col: r.cell.x - minX + 1,
		row: r.cell.y - minY + 1,
		current: r.current,
		fresh: isFresh(r),
		links: r.links,
	}));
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
	/** Reasons it must stay hidden: 'cinematic', 'dead', 'paused'. */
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

	render(cells: MinimapCell[]): void {
		this.grid.replaceChildren(
			...cells.map((c) => {
				const cell = document.createElement('span');
				cell.className = 'minimap-room';
				cell.dataset.room = c.roomId;
				cell.style.gridColumn = String(c.col);
				cell.style.gridRow = String(c.row);
				if (c.current) cell.dataset.current = 'true';
				if (c.fresh) cell.dataset.fresh = 'true';
				for (const side of c.links) {
					const link = document.createElement('span');
					link.className = `minimap-link minimap-link-${side}`;
					cell.append(link);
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
	}
}
