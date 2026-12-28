import type { Vec2, Vec3 } from '@core/types';
import type { Box } from './clear';
import { WIDEST } from './duel';
import type { CameraRig } from './framing';

/** Where the picture looks, and from how far. */
export interface Look extends Vec2 {
	distance: number;
}

/** What of the HUD a kneeling guardian and the heir are kept out from under. Not its plea: that hangs beside it and goes where it goes. */
const BOXES = '.hud-hearts, .hud-coins, .hud-tr, .hud-guardian > *, .hud-teach, .minimap[data-visible="true"], .touch-menu-button, .touch-button, .touch-stick';
/** The stick's place, which goes while the stick is held. */
const REST = '.touch-rest';

/** Pixels kept between them and a box or the edge of the screen. */
const ROOM = 10;
/** What the guardian needs above it, pixels: the exit arrows stand along the top. */
const ARROWS = 48;
/** What it says hangs over its head, and needs its own height there. */
const PLEA = '.hud-bark[data-anchor="world"]';
/** Points on the heir: feet, middle to each side, and head. */
const HEIR = [[0, 0], [-0.45, 0.9], [0.45, 0.9], [0, 1.8]] as const;
/** The heir counts for more than a part of the guardian. */
const HEIR_WEIGHT = 3;
/**
 * What chooses between pictures as clear, together less than one hidden point: near over far, the guardian about the
 * middle of what the bar leaves free, and little movement. For the widest picture, each screen height off, each metre.
 */
const COSTS = { wide: 0.5, off: 0.2, metre: 0.004 };
/** Where on the screen the guardian is best, as a share of its height from the top. */
const MIDDLE = 0.4;
/** How much better a picture must be to leave one as clear for it. */
const WORTH = 0.15;
/** How far aside it looks for a clear picture, and in what steps, metres. */
const ASIDE = 9;
const STEP = 0.75;
/** Up to `NEAR` metres from it the picture is the guardian's as much as the heir's, and from `FAR` on the heir's alone, as in the fight: they are walking away to spare it. */
const NEAR = 5;
const FAR = 8;
/** Seconds between looks at the page, as the HUD and the heir move. */
const EVERY = 0.2;

export interface Screen {
	width: number;
	height: number;
	boxes: readonly Box[];
	/** Kept free over the guardian, pixels from the top. */
	head?: number;
}

/** Where a point of the room is on the screen from `look`, in pixels, or null behind the lens. */
function onScreen(look: Look, { x, y, z }: Vec3, rig: CameraRig, { width, height }: Screen): { x: number; y: number } | null {
	const p = (rig.pitchDeg * Math.PI) / 180;
	const [sin, cos, tan] = [Math.sin(p), Math.cos(p), Math.tan((rig.fovDeg * Math.PI) / 360)];
	const depth = look.distance - (z - look.z) * cos - y * sin;
	if (depth <= 0) return null;
	const scale = height / 2 / (tan * depth);
	return { x: width / 2 + (x - look.x) * scale, y: height / 2 - (y * cos - (z - look.z) * sin) * scale };
}

/** How much of the two is hidden with the picture looking at `look`: 1 for each point of the guardian, 3 for one of the heir. */
export function hiddenAt(look: Look, foe: readonly Vec3[], heir: Vec2, rig: CameraRig, screen: Screen): number {
	const { width, height, boxes, head = ARROWS } = screen;
	const hidden = (q: Vec3, top = ROOM) => {
		const at = onScreen(look, q, rig, screen);
		if (!at || at.x < ROOM || at.x > width - ROOM || at.y < top || at.y > height - ROOM) return true;
		return boxes.some((b) => at.x > b.left - ROOM && at.x < b.right + ROOM && at.y > b.top - ROOM && at.y < b.bottom + ROOM);
	};
	let sum = 0;
	for (const q of foe) if (hidden(q, head)) sum++;
	for (const [side, up] of HEIR) if (hidden({ x: heir.x + side, y: up, z: heir.z })) sum += HEIR_WEIGHT;
	return sum;
}

/** What `look` costs, coming from `from`: see `COSTS`. */
function costOf(look: Look, from: Look, foe: readonly Vec3[], rig: CameraRig, screen: Screen): number {
	const at = onScreen(look, foe[0]!, rig, screen);
	const off = at ? Math.min(1, Math.hypot(at.x - screen.width / 2, at.y - screen.height * MIDDLE) / screen.height) : 1;
	const wide = (look.distance / rig.distance - 1) / (WIDEST - 1);
	return COSTS.wide * wide + COSTS.off * off + COSTS.metre * Math.hypot(look.x - from.x, look.z - from.z);
}

/** How much of the picture a kneeling guardian has with the heir `apart` metres from it: 1 to 0, with no step anywhere. */
export function pullAt(apart: number): number {
	const t = Math.min(1, Math.max(0, (FAR - apart) / (FAR - NEAR)));
	return t * t * (3 - 2 * t);
}

/**
 * The best picture within reach of `from` for a kneeling guardian and the heir: first what hides the least of them (#750).
 * `hold` is what will become of a picture before it is drawn, to have the heir in the clear: each is judged as it will be seen.
 */
export function clearLook(from: Look, foe: readonly Vec3[], heir: Vec2, rig: CameraRig, screen: Screen, hold: (look: Look) => Look = (look) => look): { look: Look; cost: number } {
	let best = from;
	let least = Infinity;
	for (const wide of [1, 1.15, 1.3, WIDEST]) {
		for (let dx = -ASIDE; dx <= ASIDE; dx += STEP) {
			for (let dz = -ASIDE; dz <= ASIDE; dz += STEP) {
				const look = hold({ x: foe[0]!.x + dx, z: foe[0]!.z + dz, distance: rig.distance * wide });
				const cost = costOf(look, from, foe, rig, screen);
				if (cost >= least) continue;
				const all = cost + hiddenAt(look, foe, heir, rig, screen);
				if (all < least) [best, least] = [look, all];
			}
		}
	}
	return { look: best, cost: least };
}

/** Holds a kneeling guardian and the heir in the clear part of the screen until the heir has chosen. */
export class KneelView {
	private look: Look | null = null;
	private rest: Box | null = null;
	private wait = 0;

	clear(): void {
		this.look = null;
		this.wait = 0;
	}

	/** The picture to ease to. It changes only for a clearly better one. */
	follow(overlay: HTMLElement, dt: number, from: Look, foe: readonly Vec3[], heir: Vec2, rig: CameraRig, hold: (look: Look) => Look): Look {
		this.wait -= dt;
		if (this.look && this.wait > 0) return this.look;
		this.wait = EVERY;
		const screen = this.read(overlay);
		const next = clearLook(this.look ?? from, foe, heir, rig, screen, hold);
		const now = this.look && hold(this.look);
		if (!now || next.cost < costOf(now, now, foe, rig, screen) + hiddenAt(now, foe, heir, rig, screen) - WORTH) this.look = next.look;
		return this.look!;
	}

	private read(overlay: HTMLElement): Screen {
		const frame = overlay.getBoundingClientRect();
		const boxes = (selector: string) =>
			[...overlay.querySelectorAll(selector)].flatMap((el) => {
				const b = el.getBoundingClientRect();
				return b.width && b.height ? [{ left: b.left - frame.left, top: b.top - frame.top, right: b.right - frame.left, bottom: b.bottom - frame.top }] : [];
			});
		const hud = boxes(BOXES);
		this.rest = overlay.querySelector('.touch-button') ? (boxes(REST)[0] ?? this.rest) : null;
		const head = Math.max(ARROWS, ...boxes(PLEA).map((b) => b.bottom - b.top + 2 * ROOM));
		return { width: frame.width, height: frame.height, boxes: this.rest ? [...hud, this.rest] : hud, head };
	}
}
