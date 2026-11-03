import type { MapRoom } from './mapgrid';

/** Real seconds the minimap stays up after entering a room, before it fades. */
export const MINIMAP_SECONDS = 2;
/** Rows and columns of the kingdom shown around the heir's room, so a long forest never fills the screen. */
export const MINIMAP_REACH = { x: 2, y: 3 };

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
 * room, placed on the map screen's grid. `generation` is the living heir's;
 * a room changed in it changed at the last life's end.
 */
export function minimapCells(known: MapRoom[], generation: number): MinimapCell[] {
	const here = known.find((r) => r.current);
	if (!here) return [];
	const near = known.filter((r) => Math.abs(r.cell.x - here.cell.x) <= MINIMAP_REACH.x && Math.abs(r.cell.y - here.cell.y) <= MINIMAP_REACH.y);
	const minX = Math.min(...near.map((r) => r.cell.x));
	const minY = Math.min(...near.map((r) => r.cell.y));
	return near.map((r) => ({
		roomId: r.roomId,
		col: r.cell.x - minX + 1,
		row: r.cell.y - minY + 1,
		current: r.current,
		fresh: r.stateLabel !== null && r.changedInGeneration === generation,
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
