import { t as tr } from '@core/strings';
import { ConeGeometry, Group, Mesh, Plane, Raycaster, type Sprite, Vector2, Vector3, type Camera } from 'three';
import type { WorldMaterials } from './materials';
import type { DoorTell } from './rooms';
import { CAPTION_EDGE, captionSprite, captionScale, tellIcon, type Animator } from './tells';

/**
 * How far from the centre a pin sits, in normalised screen units: clear of the frame and the HUD
 * corners. `y` is the top. `bottom` is the default bottom band; world/ raises it each frame to
 * clear whatever hud/ shows along the bottom (`bottomBand`), so a caption doesn't cover a pin (#246, #249 reviews).
 */
export const PIN_EDGE = { x: 0.86, y: 0.74, bottom: 0.74 };
/**
 * The bottom band never rises above this, however tall the bottom of the HUD gets: any higher
 * and the south pins land on the heir in the middle of the view (#249 review). On a small
 * window with a caption up, a pin overlapping the caption beats one sitting on the heir.
 */
const BOTTOM_BAND_MIN = 0.45;
/** An exit's arrow steps off the heir (`besideHeir`), so it may rise further and keep clear of a line at the foot. */
export const EXIT_BAND_MIN = 0.08;
/** Half a pin's height on screen plus a gap, normalised: how far above the HUD's top a pin's centre sits. */
const PIN_CLEARANCE = 0.14;

/**
 * The bottom band for pins, from the top edge of the HUD's bottom stack (captions, notes, the
 * controls hint) in pixels from the top of a frame `height` pixels tall.
 */
export function bottomBand(hudTop: number | null, height: number, min = BOTTOM_BAND_MIN): number {
	if (hudTop === null || height <= 0) return PIN_EDGE.bottom;
	const ndc = 1 - (2 * hudTop) / height;
	return Math.max(min, Math.min(PIN_EDGE.bottom, -(ndc + PIN_CLEARANCE)));
}
/** A tell this far inside the frame is fully on screen, so its pin hides. */
const ON_SCREEN = { x: 0.95, y: 0.92 };
/** Closest two pins may sit along the same edge, in normalised screen units, so their captions don't overlap. */
export const PIN_GAP = 0.18;
/** Pins float at this height, so they sit over the room at a steady size. */
const PIN_HEIGHT = 1.5;

/** A point on screen for a pin; `captionOnly` when the tell's own icon is in frame and only its words need pinning. */
export interface PinAt {
	x: number;
	y: number;
	captionOnly?: boolean;
}

/**
 * Where a pin for a tell at normalised screen point `ndc` goes: null while the tell itself
 * is well inside the frame, else the point where the line from the screen centre to it
 * crosses the pin box, so the pin sits on the edge in the tell's direction. A tell whose
 * icon is in frame but right at the edge gets only its caption pinned, so two icons never
 * stack (review of #114).
 */
export function pinPoint(ndc: { x: number; y: number }, behind = false, bottom: number = PIN_EDGE.bottom, out?: PinAt): PinAt | null {
	if (!behind && Math.abs(ndc.x) <= ON_SCREEN.x && Math.abs(ndc.y) <= ON_SCREEN.y) return null;
	const captionOnly = !behind && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1;
	// Behind the camera the projection flips; flip it back so the pin still points the right way.
	const x = behind ? -ndc.x : ndc.x;
	const y = behind ? -ndc.y : ndc.y;
	const s = Math.min(PIN_EDGE.x / Math.max(Math.abs(x), 1e-6), (y < 0 ? bottom : PIN_EDGE.y) / Math.max(Math.abs(y), 1e-6));
	if (out) {
		// Reused every frame by the pins, so nothing is allocated (#200).
		out.x = x * s;
		out.y = y * s;
		out.captionOnly = captionOnly;
		return out;
	}
	return captionOnly ? { x: x * s, y: y * s, captionOnly } : { x: x * s, y: y * s };
}

/** Per-edge scratch lists for spreadPins and keepClear, reused so a frame allocates nothing (#200). */
const EDGES: PinAt[][] = [[], [], [], []];
const byX = (a: PinAt, b: PinAt) => a.x - b.x;
const byY = (a: PinAt, b: PinAt) => a.y - b.y;
const byXDown = (a: PinAt, b: PinAt) => b.x - a.x;
const byYDown = (a: PinAt, b: PinAt) => b.y - a.y;
const onSide = (p: PinAt) => Math.abs(Math.abs(p.x) - PIN_EDGE.x) < 1e-6;

/**
 * Spread pins that share an edge so none sits within PIN_GAP of another along it.
 * Returns new points in the same order, or with `inPlace` moves the given ones and returns
 * the same array; nulls (hidden pins) pass through.
 */
export function spreadPins(points: (PinAt | null)[], bottom: number = PIN_EDGE.bottom, inPlace = false): (PinAt | null)[] {
	const out = inPlace ? points : points.map((p) => (p ? { ...p } : null));
	// Left and right edges run along y (lists 0 and 1); bottom and top along x (2 and 3).
	for (const e of EDGES) e.length = 0;
	for (const p of out) if (p) EDGES[onSide(p) ? (p.x < 0 ? 0 : 1) : p.y < 0 ? 2 : 3]!.push(p);
	for (let e = 0; e < EDGES.length; e++) {
		const pins = EDGES[e]!;
		if (!pins.length) continue;
		const along = e < 2 ? 'y' : 'x';
		const limit = along === 'y' ? PIN_EDGE.y : PIN_EDGE.x;
		pins.sort(along === 'y' ? byY : byX);
		for (let i = 1; i < pins.length; i++) pins[i]![along] = Math.max(pins[i]![along], pins[i - 1]![along] + PIN_GAP);
		// If that pushed the last ones off the end, slide the run back inside, but not past the other end.
		const over = pins[pins.length - 1]![along] - limit;
		if (over > 0) for (const p of pins) p[along] -= over;
		const low = along === 'y' ? -bottom : -PIN_EDGE.x;
		const under = low - pins[0]![along];
		if (under > 0) for (const p of pins) p[along] += under;
	}
	for (const e of EDGES) e.length = 0;
	return out;
}

/** A screen box, normalised, that pins keep clear of: the minimap in the top-right corner. */
export interface ScreenBox {
	x0: number;
	x1: number;
	y0: number;
	y1: number;
}

/** Half a pin's size on screen plus a gap, normalised, for keeping clear of a box. */
const PIN_HALF = { x: 0.1, y: 0.12 };

/**
 * Move pins out from under `box` (#249 review: the minimap, shown always, sits where the
 * top-right pins go). A pin on the right edge slides down below it; one on the top edge slides
 * left of it. Returns new points, or with `inPlace` moves the given ones; nulls pass through.
 */
export function keepClear(points: (PinAt | null)[], box: ScreenBox | null, inPlace = false): (PinAt | null)[] {
	if (!box) return points;
	let any = false;
	for (const p of points) if (p && isUnder(p, box)) any = true;
	if (!any) return points;
	const out = inPlace ? points : points.map((p) => (p && isUnder(p, box) ? { ...p } : p));
	const [right, top] = EDGES as [PinAt[], PinAt[]];
	right.length = top.length = 0;
	for (const p of out) {
		if (!p) continue;
		if (isUnder(p, box)) {
			if (onRight(p)) p.y = box.y0 - PIN_HALF.y;
			else p.x = box.x0 - PIN_HALF.x;
		}
		if (onRight(p) && p.y < box.y1) right.push(p);
		else if (!onRight(p) && Math.abs(p.y - PIN_EDGE.y) < 1e-6 && p.x < box.x1) top.push(p);
	}
	// Moved pins land on one spot, so step the rest of their edge away from the box, PIN_GAP apart.
	restack(right.sort(byYDown), 'y', box.y0 - PIN_HALF.y);
	restack(top.sort(byXDown), 'x', box.x0 - PIN_HALF.x);
	right.length = top.length = 0;
	return out;
}

const onRight = (p: PinAt) => Math.abs(p.x - PIN_EDGE.x) < 1e-6;
const isUnder = (p: PinAt, box: ScreenBox) => p.x + PIN_HALF.x > box.x0 && p.x - PIN_HALF.x < box.x1 && p.y + PIN_HALF.y > box.y0 && p.y - PIN_HALF.y < box.y1;

function restack(pins: PinAt[], along: 'x' | 'y', start: number): void {
	let next = start;
	for (const p of pins) {
		if (p[along] > next) p[along] = next;
		next = p[along] - PIN_GAP;
	}
}

/** Whether a pin at `p`, `half` its size with a gap, sits on `b`. */
export const sitsOn = (p: PinAt, half: { x: number; y: number }, b: ScreenBox): boolean => p.x + half.x > b.x0 && p.x - half.x < b.x1 && p.y + half.y > b.y0 && p.y - half.y < b.y1;

/**
 * Where a pin that sits on the heir goes: along its own edge to one side of `heir`, or null when neither side
 * is `clear`. It keeps to `side`, where it stood last, so it doesn't
 * hop about while the heir stands under it.
 */
export function besideHeir(at: PinAt, heir: ScreenBox, half: { x: number; y: number }, side: number, clear: (p: PinAt) => boolean): { at: PinAt; side: number } | null {
	const upright = onSide(at);
	const [low, high] = upright ? [heir.y0 - half.y, heir.y1 + half.y] : [heir.x0 - half.x, heir.x1 + half.x];
	const nearer = (upright ? at.y : at.x) * 2 < low + high ? -1 : 1;
	const first = side || nearer;
	for (const s of [first, -first]) {
		const to = s < 0 ? low : high;
		const p = upright ? { ...at, y: to } : { ...at, x: to };
		// A pin on the edge can sit a rounding error past it.
		if (Math.abs(p.x) <= PIN_EDGE.x + 1e-6 && Math.abs(p.y) <= PIN_EDGE.y + 1e-6 && clear(p)) return { at: p, side: s };
	}
	return null;
}

/** How finely the edge is searched for a clear spot, normalised. */
const SLIDE_STEP = 0.02;

/**
 * The clear spot nearest `at` along the whole edge pins ride, or null when there is none. `aspect` is the screen's
 * width over its height. The arrow turns to its door from wherever it ends up.
 */
export function nextClear(at: PinAt, bottom: number, aspect: number, clear: (p: PinAt) => boolean): PinAt | null {
	let best: PinAt | null = null;
	let distance = Infinity;
	const consider = (x: number, y: number) => {
		const d = Math.hypot((x - at.x) * aspect, y - at.y);
		if (d < distance && clear({ x, y })) {
			best = { ...at, x, y };
			distance = d;
		}
	};
	for (let x = -PIN_EDGE.x; x <= PIN_EDGE.x; x += SLIDE_STEP) {
		consider(x, PIN_EDGE.y);
		consider(x, -bottom);
	}
	for (let y = -bottom; y <= PIN_EDGE.y; y += SLIDE_STEP) {
		consider(-PIN_EDGE.x, y);
		consider(PIN_EDGE.x, y);
	}
	return best;
}

export interface TellPin {
	group: Group;
	/**
	 * Where this frame's pin goes on screen, or null while the tell is in view; `bottom` is the
	 * bottom band. The point is the pin's own, rewritten each frame.
	 */
	aim(camera: Camera, bottom?: number): PinAt | null;
	/** Place the pin at a screen point from aim (after spreadPins), or hide it. `height` is the screen's, in pixels. */
	place(at: PinAt | null, camera: Camera, height?: number, textScale?: number): void;
	/** Once placed: its words go if they would lie on `said`, the words already up, else join them. Returns whether they are up. */
	yieldTo?(said: ScreenBox[]): boolean;
	animate: Animator;
}

/** A pin's caption beside the door's own: smaller, as the pin is larger. */
const PIN_CAPTION = 0.8;
const spot = new Vector3();

/** Add words at `b` to those already up, unless they would lie on some of them. */
export function joins(b: ScreenBox | null, said: ScreenBox[]): boolean {
	if (!b || said.some((o) => o.x0 < b.x1 && b.x0 < o.x1 && o.y0 < b.y1 && b.y0 < o.y1)) return false;
	said.push(b);
	return true;
}

/** Draw a pin's words large enough to read, slid in from the frame's side, and over the icon where there is no room under it. Returns where they are. */
function keepCaption(caption: Sprite, camera: Camera, height: number, textScale: number): ScreenBox {
	const pin = caption.parent!;
	const metre = pin.scale.x;
	const size = caption.userData.size as { w: number; h: number };
	const k = captionScale(caption, PIN_CAPTION * metre, camera, height, textScale) * PIN_CAPTION;
	caption.scale.set(size.w * k, size.h * k, 1);
	pin.updateWorldMatrix(true, false);
	const e = camera.projectionMatrix.elements;
	const depth = -spot.copy(pin.position).applyMatrix4(camera.matrixWorldInverse).z;
	const half = (caption.scale.x * metre * e[0]!) / depth / 2;
	const tall = ((0.36 + caption.scale.y) * metre * e[5]!) / depth;
	spot.copy(pin.position).project(camera);
	const over = spot.y - tall < -CAPTION_EDGE;
	caption.center.y = over ? 0 : 1;
	caption.position.y = over ? 0.36 : -0.36;
	const room = Math.max(0, CAPTION_EDGE - half);
	const x = Math.max(-room, Math.min(room, spot.x));
	caption.position.x = ((x - spot.x) * depth) / e[0]! / metre;
	const near = (0.36 * metre * e[5]!) / depth;
	return { x0: x - half, x1: x + half, y0: over ? spot.y + near : spot.y - tall, y1: over ? spot.y + tall : spot.y - near };
}

/**
 * A copy of a door tell's icon and caption pinned to the screen edge while the tell itself
 * is off screen, with an arrow towards the door. Rooms are wider than the view, so the tell
 * on the door ahead is often out of frame when the heir walks in (M2 QA H1).
 */
export function buildTellPin(tell: DoorTell, mats: WorldMaterials, target: () => Vector3, door: { x: number; z: number }): TellPin {
	const group = new Group();
	group.name = 'tell-pin';
	group.visible = false;
	// A little larger than the door's own icon: it has to read at the edge of the frame.
	group.scale.setScalar(1.3);
	const icon = tellIcon(tell.kind, mats);
	icon.group.traverse((o) => {
		if (o instanceof Mesh) {
			o.material = mats.tellIconOverlay;
			o.renderOrder = 9;
		}
	});
	group.add(icon.group);
	const arrow = new Mesh(new ConeGeometry(0.16, 0.4, 3), mats.tellIconOverlay);
	arrow.renderOrder = 9;
	// Cone points up its y axis; lay it flat so it points along +z, then yaw the holder.
	arrow.rotation.x = Math.PI / 2;
	const arrowHolder = new Group();
	arrowHolder.add(arrow);
	group.add(arrowHolder);
	const caption = captionSprite(tr(tell.label));
	if (caption) {
		// Hangs under the icon, so it grows down and away from it.
		caption.center.set(0.5, 1);
		caption.position.y = -0.36;
		group.add(caption);
	}

	const ndc = new Vector3();
	const ray = new Raycaster();
	const plane = new Plane(new Vector3(0, 1, 0), -PIN_HEIGHT);
	const hit = new Vector3();
	const screen = new Vector2();
	const at: PinAt = { x: 0, y: 0 };
	let words: ScreenBox | null = null;
	return {
		group,
		animate: icon.animate,
		yieldTo(said) {
			return !!caption && group.visible && (caption.visible = joins(words, said));
		},
		aim(camera, bottom) {
			ndc.copy(target()).project(camera);
			// project() puts points behind the camera at z > 1.
			return pinPoint(ndc, ndc.z > 1, bottom, at);
		},
		place(at, camera, height = 0, textScale = 1) {
			if (!at) {
				group.visible = false;
				return;
			}
			ray.setFromCamera(screen.set(at.x, at.y), camera);
			if (!ray.ray.intersectPlane(plane, hit)) {
				group.visible = false;
				return;
			}
			group.position.copy(hit);
			group.visible = true;
			icon.group.visible = arrowHolder.visible = !at.captionOnly;
			// The arrow sits on the door's side of the icon and points at the door.
			const yaw = Math.atan2(door.x - hit.x, door.z - hit.z);
			arrowHolder.rotation.y = yaw;
			arrow.position.set(0, 0, 0.6);
			if (caption) words = keepCaption(caption, camera, height, textScale);
		},
	};
}
