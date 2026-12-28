import type { Vec2, Vec3 } from '@core/types';
import type { Box } from './clear';
import { DUEL_RANGE, WIDEST } from './duel';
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
/** Points on the heir: feet, middle to each side, and head. */
const HEIR = [[0, 0], [-0.45, 0.9], [0.45, 0.9], [0, 1.8]] as const;
/** The heir counts for more than a part of the guardian. */
const HEIR_WEIGHT = 3;
/** What a metre aside, and a metre further off, are worth: a tenth of one hidden point at most, so they only choose between pictures as clear. */
const PER_METRE = 0.008;
/** How far aside it looks for a clear picture, and in what steps, metres. */
const ASIDE = 9;
const STEP = 0.75;
/** Metres from the guardian at which the picture is theirs again, as in the fight, and at which it comes back. */
const LEAVES = DUEL_RANGE;
const RETURNS = DUEL_RANGE - 2;
/** Seconds between looks at the page, as the HUD and the heir move. */
const EVERY = 0.2;

export interface Screen {
	width: number;
	height: number;
	boxes: readonly Box[];
}

/** How much of the two is hidden with the picture looking at `look`: 1 for each point of the guardian, 3 for one of the heir. */
export function hiddenAt(look: Look, foe: readonly Vec3[], heir: Vec2, rig: CameraRig, { width, height, boxes }: Screen): number {
	const p = (rig.pitchDeg * Math.PI) / 180;
	const [sin, cos, tan] = [Math.sin(p), Math.cos(p), Math.tan((rig.fovDeg * Math.PI) / 360)];
	const hidden = (x: number, y: number, z: number) => {
		const depth = look.distance - (z - look.z) * cos - y * sin;
		if (depth <= 0) return true;
		const px = width / 2 + ((x - look.x) / (tan * depth)) * (height / 2);
		const py = height / 2 - ((y * cos - (z - look.z) * sin) / (tan * depth)) * (height / 2);
		if (px < ROOM || px > width - ROOM || py < ROOM || py > height - ROOM) return true;
		return boxes.some((b) => px > b.left - ROOM && px < b.right + ROOM && py > b.top - ROOM && py < b.bottom + ROOM);
	};
	let sum = 0;
	for (const q of foe) if (hidden(q.x, q.y, q.z)) sum++;
	for (const [side, up] of HEIR) if (hidden(heir.x + side, up, heir.z)) sum += HEIR_WEIGHT;
	return sum;
}

/** The picture nearest to `from` that hides the least of a kneeling guardian and the heir (#750). It pulls out to `WIDEST` at most. */
export function clearLook(from: Look, foe: readonly Vec3[], heir: Vec2, rig: CameraRig, screen: Screen): Look {
	let best = from;
	let least = Infinity;
	for (const wide of [1, 1.15, 1.3, WIDEST]) {
		const distance = rig.distance * wide;
		for (let dx = -ASIDE; dx <= ASIDE; dx += STEP) {
			for (let dz = -ASIDE; dz <= ASIDE; dz += STEP) {
				const cost = (Math.hypot(dx, dz) + Math.abs(distance - from.distance)) * PER_METRE;
				if (cost >= least) continue;
				const look = { x: from.x + dx, z: from.z + dz, distance };
				const all = cost + hiddenAt(look, foe, heir, rig, screen);
				if (all < least) [best, least] = [look, all];
			}
		}
	}
	return best;
}

/** Holds a kneeling guardian and the heir in the clear part of the screen until the heir has chosen. */
export class KneelView {
	private look: Look | null = null;
	private rest: Box | null = null;
	private wait = 0;
	private away = false;

	clear(): void {
		this.look = null;
		this.wait = 0;
		this.away = false;
	}

	/** The picture to ease to, or null with the heir too far off. It changes only once the last one hides something it need not. */
	follow(overlay: HTMLElement, dt: number, from: Look, foe: readonly Vec3[], heir: Vec2, rig: CameraRig): Look | null {
		const apart = Math.hypot(foe[0]!.x - heir.x, foe[0]!.z - heir.z);
		this.away = apart > (this.away ? RETURNS : LEAVES);
		if (this.away) return (this.look = null);
		this.wait -= dt;
		if (this.look && this.wait > 0) return this.look;
		this.wait = EVERY;
		const screen = this.read(overlay);
		const now = this.look && hiddenAt(this.look, foe, heir, rig, screen);
		if (now === 0) return this.look;
		const next = clearLook(this.look ?? from, foe, heir, rig, screen);
		if (now === null || hiddenAt(next, foe, heir, rig, screen) < now) this.look = next;
		return this.look;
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
		return { width: frame.width, height: frame.height, boxes: this.rest ? [...hud, this.rest] : hud };
	}
}
