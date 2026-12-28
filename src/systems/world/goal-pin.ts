import { ExtrudeGeometry, Group, Mesh, Plane, Quaternion, Raycaster, Shape, Vector2, Vector3, type Camera } from 'three';
import type { WorldMaterials } from './materials';
import { PIN_EDGE, pinPoint, type ScreenBox } from './tell-pins';

/** Pins on the edge float at this height, like the door-tell pins. */
const PIN_HEIGHT = 1.5;
/** Half the star and its arrow on screen, normalised, for keeping off the HUD. */
const HALF = { x: 0.07, y: 0.11 };
/** How much further in than the star a guardian's mark rides, so its arrow stands clear of the boss bar and the hints. */
export const FOE_INSET = 0.12;
/** A guardian's mark in blue, and in the red of its ring (guardian/views.ts, `TELL`) for as long as that is out. */
export const FOE_COLOUR = { calm: 0x7fd8ff, windingUp: 0xff3b30 } as const;
/** It grows too, so the change doesn't rest on hue. */
const FOE_SWELL = 1.2;
/** On a screen taller than a phone held sideways, a pin this size is larger than it need be. */
const PHONE_HEIGHT = 500;
const FOE_LARGE_SCREEN = 0.75;
/** How large a guardian's mark is drawn on a screen `height` pixels tall. */
export const foeSize = (height: number, windingUp: boolean): number => (height > PHONE_HEIGHT ? FOE_LARGE_SCREEN : 1) * (windingUp ? FOE_SWELL : 1);

/** How finely the edge is searched for a clear spot, normalised. */
const SEARCH_STEP = 0.04;

/** Where the star goes: over its target, or on the screen's edge with an arrow towards it. */
export interface GoalAt {
	x: number;
	y: number;
	edge: boolean;
}

/** Whether a pin at `p` would sit on `b`. */
export const covers = (p: { x: number; y: number }, b: ScreenBox) => p.x + HALF.x > b.x0 && p.x - HALF.x < b.x1 && p.y + HALF.y > b.y0 && p.y - HALF.y < b.y1;

/**
 * The spot nearest `at` that no box covers: `at` itself, else the nearest clear spot along the edge the other
 * pins ride. With every spot covered it stays at `at`. `inset` draws that edge in. A target in view but under the HUD goes to the edge too.
 */
export function clearSpot(at: GoalAt, boxes: readonly ScreenBox[], bottom: number = PIN_EDGE.bottom, inset = 0): GoalAt {
	const top = PIN_EDGE.y - inset;
	// Half as much at the sides: a share of the width is about twice the pixels.
	const side = PIN_EDGE.x - inset / 2;
	bottom -= inset;
	const clear = (p: { x: number; y: number }) => !boxes.some((b) => covers(p, b));
	if (at.edge) at = { ...at, x: Math.max(-side, Math.min(side, at.x)), y: Math.min(top, Math.max(at.y, -bottom)) };
	if (clear(at)) return at;
	let best: GoalAt = at;
	let distance = Infinity;
	const consider = (x: number, y: number) => {
		const d = Math.hypot(x - at.x, y - at.y);
		if (d < distance && clear({ x, y })) {
			best = { x, y, edge: true };
			distance = d;
		}
	};
	for (let x = -side; x <= side; x += SEARCH_STEP) {
		consider(x, top);
		consider(x, -bottom);
	}
	for (let y = -bottom; y <= top; y += SEARCH_STEP) {
		consider(-side, y);
		consider(side, y);
	}
	return best;
}

export interface GoalPin {
	group: Group;
	/** Where the star wants to be this frame. */
	aim(camera: Camera): GoalAt;
	/** Draw it there, or hide it. */
	place(at: GoalAt | null, camera: Camera): void;
	animate(t: number): void;
	dispose(): void;
}

function starShape(r: number): Shape {
	const shape = new Shape();
	for (let i = 0; i < 10; i++) {
		const a = Math.PI / 2 + (i * Math.PI) / 5;
		const d = i % 2 ? r * 0.45 : r;
		if (i === 0) shape.moveTo(Math.cos(a) * d, Math.sin(a) * d);
		else shape.lineTo(Math.cos(a) * d, Math.sin(a) * d);
	}
	return shape.closePath() as Shape;
}

/** A guardian's head: a long face under two horns that sweep up and out. `grow` makes its rim. */
function hornsShape(grow: number): Shape {
	const g = grow;
	const right: [number, number][] = [[0.14 + g, -0.46 - g], [0.27 + g, -0.02], [0.44 + g, 0.08 - g * 0.6], [0.58 + g, 0.5 + g], [0.36 - g * 0.4, 0.28 + g], [0.2 - g * 0.3, 0.2 + g]];
	const shape = new Shape();
	right.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
	for (const [x, y] of [...right].reverse()) shape.lineTo(-x, y);
	return shape.closePath() as Shape;
}

/** An arrowhead just outside the star, pointing up; `grow` makes its rim. */
function arrowShape(grow: number): Shape {
	const shape = new Shape();
	shape.moveTo(0, 1.2 + grow * 1.6);
	shape.lineTo(-0.3 - grow * 1.5, 0.76 - grow);
	shape.lineTo(0.3 + grow * 1.5, 0.76 - grow);
	return shape.closePath() as Shape;
}

/** The family's chest with its lid down: a box under an arched lid. `grow` makes its rim. */
function chestShape(grow: number): Shape {
	const [w, foot, top] = [0.52 + grow, -0.4 - grow, 0.14];
	const shape = new Shape();
	shape.moveTo(-w, foot);
	shape.lineTo(w, foot);
	shape.lineTo(w, top);
	shape.bezierCurveTo(w, 0.46 + grow, -w, 0.46 + grow, -w, top);
	return shape.closePath() as Shape;
}

function box(x: number, y: number, w: number, h: number): Shape {
	const shape = new Shape();
	shape.moveTo(x - w / 2, y - h / 2);
	shape.lineTo(x + w / 2, y - h / 2);
	shape.lineTo(x + w / 2, y + h / 2);
	shape.lineTo(x - w / 2, y + h / 2);
	return shape.closePath() as Shape;
}

/** Its brass: two straps, the lid's edge and the lock. */
const chestBrass = (): Shape[] => [box(-0.33, -0.05, 0.1, 0.66), box(0.33, -0.05, 0.1, 0.66), box(0, 0.06, 1, 0.08), box(0, 0, 0.2, 0.24)];

/** What a pin that leads somewhere shows: the goal's star, the head of a guardian that is out of the picture, or the family's chest left shut. */
export type PinMark = 'star' | 'horns' | 'chest';

/**
 * The goal's star (#571): the map's own mark, shown in play once the player seems lost. It stands over the
 * door or prop that leads on, or rides the screen's edge with an arrow towards it, as a door tell's pin does.
 * A star, where exits have a plain arrow and changed rooms their icon, so it reads by shape.
 * With `chest` it is the family's chest, left shut, over the door back to it (#726).
 * With `horns` it is the mark of a guardian out of the picture (#651), in the colour of a fighting one's outline.
 */
export function buildGoalPin(mats: WorldMaterials, target: { x: number; y: number; z: number }, mark: PinMark = 'star'): GoalPin {
	const group = new Group();
	group.name = { star: 'goal-pin', horns: 'foe-pin', chest: 'chest-pin' }[mark];
	group.visible = false;
	const flat = { depth: 0.02, bevelEnabled: false };
	const star = new Group();
	const colour = { star: mats.goalStar, horns: mats.foePin, chest: mats.chestPin }[mark];
	const drawn = { star: () => [starShape(0.42), starShape(0.6)], horns: () => [hornsShape(0), hornsShape(0.11)], chest: () => [chestShape(0), chestShape(0.1)] }[mark]();
	const face = new Mesh(new ExtrudeGeometry(drawn[0], flat), colour);
	const rim = new Mesh(new ExtrudeGeometry(drawn[1], flat), mats.goalRim);
	if (mark === 'chest') {
		const brass = new Mesh(new ExtrudeGeometry(chestBrass(), flat), mats.chestPinBrass);
		brass.position.z = 0.03;
		brass.renderOrder = 12;
		star.add(brass);
	}
	rim.position.z = -0.03;
	star.add(rim, face);
	const holder = new Group();
	const arrow = new Mesh(new ExtrudeGeometry(arrowShape(0), flat), colour);
	const arrowRim = new Mesh(new ExtrudeGeometry(arrowShape(0.1), flat), mats.goalRim);
	arrowRim.position.z = -0.03;
	holder.add(arrowRim, arrow);
	group.add(holder, star);
	// Over the other pins; each rim under its own face.
	rim.renderOrder = arrowRim.renderOrder = 10;
	face.renderOrder = arrow.renderOrder = 11;

	/** Read each frame: a guardian moves. */
	const spot = new Vector3();
	const ndc = new Vector3();
	const ray = new Raycaster();
	const plane = new Plane(new Vector3(0, 1, 0), -PIN_HEIGHT);
	const hit = new Vector3();
	const screen = new Vector2();
	const toward = new Vector3();
	const turn = new Quaternion();
	const FACING = new Vector3(0, 0, 1);
	return {
		group,
		animate: (t) => {
			star.position.y = 0.08 * Math.sin(t * 3);
		},
		aim(camera) {
			ndc.copy(spot.copy(target)).project(camera);
			const pinned = pinPoint(ndc, ndc.z > 1);
			return pinned ? { x: pinned.x, y: pinned.y, edge: true } : { x: ndc.x, y: ndc.y, edge: false };
		},
		place(at, camera) {
			group.visible = false;
			if (!at) return;
			if (at.edge) {
				ray.setFromCamera(screen.set(at.x, at.y), camera);
				if (!ray.ray.intersectPlane(plane, hit)) return;
				group.position.copy(hit);
				// Flat to the screen like the star, turned the way the target lies as the camera sees it.
				toward.subVectors(spot, hit).applyQuaternion(turn.copy(camera.quaternion).invert());
				holder.quaternion.copy(camera.quaternion).multiply(turn.setFromAxisAngle(FACING, Math.atan2(-toward.x, toward.y)));
			} else group.position.copy(spot);
			holder.visible = at.edge;
			star.quaternion.copy(camera.quaternion);
			group.visible = true;
		},
		dispose() {
			group.removeFromParent();
			group.traverse((o) => o instanceof Mesh && o.geometry.dispose());
		},
	};
}
