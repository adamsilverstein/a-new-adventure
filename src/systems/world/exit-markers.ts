import {
	AdditiveBlending,
	DataTexture,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	Plane,
	PlaneGeometry,
	Quaternion,
	Raycaster,
	Shape,
	ShapeGeometry,
	Vector2,
	Vector3,
	type Camera,
} from 'three';
import { kit, pathStone, torchFlame } from '@art/kit/index';
import { PALETTE } from '@art/palette';
import { DOOR_TRIGGER_DEPTH } from './geometry';
import { pinPoint, type PinAt, type TellPin } from './tell-pins';
import type { Animator } from './tells';

/** Warm lamplight for exits; colour-safe swaps it for white, so exits read by value alone. */
export const EXIT_GLOW = { warm: PALETTE.sun, safe: 0xffffff } as const;
/** A barred door's cross. */
const EXIT_BARRED = { warm: 0xb8443a, safe: 0xffffff } as const;
/** The edge arrow: paler than the glow, so it stands off its dark rim. */
const EXIT_PIN = { warm: 0xffe8c0, safe: 0xffffff } as const;

/** How each kind of room marks its exits: path stones outdoors, torches indoors. */
export type ExitStyle = 'village' | 'forest' | 'indoor';

/** Exit materials, shared by every exit in a room and owned by world/'s materials. */
export function createExitMaterials() {
	const size = 64;
	const data = new Uint8Array(size * size * 4);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const r = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
			const a = Math.max(0, 1 - r) ** 1.6;
			data.set([255, 255, 255, Math.round(a * 255)], (y * size + x) * 4);
		}
	}
	const falloff = new DataTexture(data, size, size);
	falloff.needsUpdate = true;
	// Even light across the opening, fading only at its sides and its inner edge, so the lit patch is the trigger's shape.
	const sill = new Uint8Array(size * size * 4);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const u = (x + 0.5) / size;
			const v = (y + 0.5) / size;
			const side = Math.min(1, Math.min(u, 1 - u) / 0.12);
			const inner = Math.min(1, (1 - v) / 0.25);
			sill.set([255, 255, 255, Math.round(side * inner * 255)], (y * size + x) * 4);
		}
	}
	const sillMap = new DataTexture(sill, size, size);
	sillMap.needsUpdate = true;
	return {
		/** A soft glow round a torch flame. */
		exitGlow: new MeshBasicMaterial({ color: EXIT_GLOW.warm, map: falloff, transparent: true, opacity: 0.55, depthWrite: false, blending: AdditiveBlending }),
		/** Light across the threshold: exactly the floor that takes the heir through. */
		exitSill: new MeshBasicMaterial({ color: EXIT_GLOW.warm, map: sillMap, transparent: true, opacity: 0.5, depthWrite: false, blending: AdditiveBlending }),
		/** Chevrons on the threshold, pointing out through the door. */
		exitArrow: new MeshBasicMaterial({ color: EXIT_PIN.warm, transparent: true, opacity: 0.9, depthWrite: false, side: DoubleSide }),
		/** Path stones leading in from the doorway, lit from within. */
		exitStone: new MeshStandardMaterial({ color: PALETTE.cobble, emissive: EXIT_GLOW.warm, emissiveIntensity: 0.35, roughness: 0.9, flatShading: true }),
		/** The cross on a barred door's threshold: rust red, and white when colour-safe; it reads by shape either way. */
		exitBarred: new MeshBasicMaterial({ color: EXIT_BARRED.warm, transparent: true, opacity: 0.9, depthWrite: false, side: DoubleSide }),
		/** A dark patch under the cross, so it reads on light floors too. */
		exitBarredShade: new MeshBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0.45, depthWrite: false }),
		/** Torch flames, shaded in greys so they go white too. */
		exitFlame: new MeshBasicMaterial({ color: EXIT_GLOW.warm, vertexColors: true }),
		/** The off-screen arrow draws over walls and trees, like the door-tell pins. */
		exitPin: new MeshBasicMaterial({ color: EXIT_PIN.warm, depthTest: false, transparent: true }),
		/** A dark rim round the arrow, so it reads on grass, stone and sky alike. */
		exitPinRim: new MeshBasicMaterial({ color: 0x2a2018, depthTest: false, transparent: true }),
	};
}

export type ExitMaterials = ReturnType<typeof createExitMaterials>;

/** Colour-safe: the warm glow goes white. Stones keep their colour; their light goes white too. */
export function applyExitPalette(mats: ExitMaterials, colourSafe: boolean): void {
	const c = colourSafe ? EXIT_GLOW.safe : EXIT_GLOW.warm;
	mats.exitGlow.color.setHex(c);
	mats.exitSill.color.setHex(c);
	mats.exitArrow.color.setHex(colourSafe ? EXIT_PIN.safe : EXIT_PIN.warm);
	mats.exitBarred.color.setHex(colourSafe ? EXIT_BARRED.safe : EXIT_BARRED.warm);
	mats.exitStone.emissive.setHex(c);
	// Brighter than white, so it glows like the campfires and lanterns.
	mats.exitFlame.color.setHex(c).multiplyScalar(2.4);
	mats.exitPin.color.setHex(colourSafe ? EXIT_PIN.safe : EXIT_PIN.warm);
}

/** How far the threshold floor runs out past the wall line, onto the sill. */
const SILL_OUT = 0.6;

/** A flat chevron pointing along -z (out through the door), `size` metres across. */
function chevronGeometry(size: number): ShapeGeometry {
	const h = size / 2;
	const t = size * 0.28;
	const shape = new Shape();
	shape.moveTo(-h, h * 0.6);
	shape.lineTo(0, -h * 0.4);
	shape.lineTo(h, h * 0.6);
	shape.lineTo(h, h * 0.6 + t);
	shape.lineTo(0, -h * 0.4 + t);
	shape.lineTo(-h, h * 0.6 + t);
	shape.closePath();
	// Shape space is x/y; lay it on the floor so its point (-y) aims at -z.
	return new ShapeGeometry(shape).rotateX(Math.PI / 2);
}

/**
 * The lit threshold just inside a door, in the door's local frame (+z into the
 * room, x along the wall). The light covers exactly the floor that takes the
 * heir through (the opening's width, out to DOOR_TRIGGER_DEPTH), and chevrons
 * on it point out through the door (#208). Outdoors two path stones sit on it;
 * indoors a pair of torches flank it, so every exit reads from anywhere in the
 * room. Without `floor` it leaves the light and stones off, for a door tell's
 * own floor marks (#199); the chevrons stay, so the door is still the target.
 */
export function buildExitMarker(width: number, style: ExitStyle, mats: ExitMaterials, seed: number, floor = true): { group: Group; anchor: Group; animate: Animator } {
	const group = new Group();
	group.name = 'exit-marker';
	const depth = SILL_OUT + DOOR_TRIGGER_DEPTH;
	const pool = floor ? new Mesh(new PlaneGeometry(width, depth), mats.exitSill) : null;
	if (pool) {
		pool.name = 'exit-floor';
		pool.rotation.x = -Math.PI / 2;
		pool.position.set(0, 0.03, (DOOR_TRIGGER_DEPTH - SILL_OUT) / 2);
		pool.renderOrder = 2;
		group.add(pool);
	}
	// Two chevrons, one behind the other, drifting out through the door.
	const chevrons = [0, 1].map(() => {
		const c = new Mesh(chevronGeometry(Math.min(0.9, width * 0.45)), mats.exitArrow);
		c.name = 'exit-arrow';
		c.renderOrder = 3;
		group.add(c);
		return c;
	});
	if (style === 'indoor') {
		for (const side of [-1, 1]) {
			const torch = new Group();
			torch.position.set(side * (width / 2 + 0.35), 0, 0.3);
			const post = kit.torch({ seed: side + 2 });
			// A thin post beside its own light: not worth a draw call each for a shadow.
			post.traverse((o) => (o.castShadow = false));
			const flame = new Mesh(torchFlame(), mats.exitFlame);
			flame.position.y = 1.5;
			const halo = new Mesh(new PlaneGeometry(1.1, 1.1), mats.exitGlow);
			halo.position.y = 1.7;
			halo.rotation.x = -0.9;
			halo.renderOrder = 2;
			flame.name = 'exit-flame';
			torch.add(post, flame, halo);
			group.add(torch);
		}
	} else if (floor) {
		// Two stones either side of the chevrons, on the lit floor, so standing on them takes the heir through.
		let s = seed;
		const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
		for (const side of [-1, 1]) {
			const r = (style === 'forest' ? 0.24 : 0.27) + rand() * 0.05;
			const stone = new Mesh(pathStone(r, seed + side), mats.exitStone);
			stone.rotation.y = rand() * Math.PI;
			stone.position.set(side * (width / 2 - 0.4) + (rand() - 0.5) * 0.1, 0, 0.35 + rand() * 0.3);
			stone.receiveShadow = true;
			stone.name = 'exit-floor';
			group.add(stone);
		}
	}
	// What the edge arrow aims at and what e2e checks is in frame: the middle of the lit threshold, at knee height.
	const anchor = new Group();
	anchor.name = 'exit-anchor';
	anchor.position.set(0, 0.5, DOOR_TRIGGER_DEPTH / 2);
	group.add(anchor);
	const phase = (seed % 1000) / 160;
	const place = (t: number) => {
		chevrons.forEach((c, i) => {
			// From the inner edge of the light out to the wall line, fading in and out.
			const k = (t * 0.6 + phase + i / chevrons.length) % 1;
			c.position.set(0, 0.04, DOOR_TRIGGER_DEPTH - 0.15 - k * (DOOR_TRIGGER_DEPTH - 0.1));
			c.scale.setScalar(Math.sin(k * Math.PI) ** 0.5);
		});
	};
	place(0);
	return {
		group,
		anchor,
		animate: (t) => {
			place(t);
		},
	};
}

/**
 * A barred door's threshold, in the same door-local frame: a dark patch with a cross on it
 * where an open door has its light and chevrons, so which doors go through reads at a glance (#209).
 */
export function buildBarredMarker(width: number, mats: ExitMaterials): Group {
	const group = new Group();
	group.name = 'exit-barred';
	const shade = new Mesh(new PlaneGeometry(width, DOOR_TRIGGER_DEPTH), mats.exitBarredShade);
	shade.rotation.x = -Math.PI / 2;
	shade.position.set(0, 0.03, DOOR_TRIGGER_DEPTH / 2);
	shade.renderOrder = 2;
	group.add(shade);
	const span = Math.min(width, DOOR_TRIGGER_DEPTH) * 0.95;
	for (const a of [Math.PI / 4, -Math.PI / 4]) {
		const bar = new Mesh(new PlaneGeometry(span * 1.25, 0.16), mats.exitBarred);
		bar.rotation.set(-Math.PI / 2, 0, a);
		bar.position.set(0, 0.04, DOOR_TRIGGER_DEPTH / 2);
		bar.renderOrder = 3;
		group.add(bar);
	}
	return group;
}

/** Pins float at this height, like the door-tell pins. */
const PIN_HEIGHT = 1.5;
const FACING = new Vector3(0, 0, 1);

/** How long the edge arrow is on a screen `height` pixels tall: the same towards every door, however far off it lies. */
export const exitPinSize = (height: number): number => Math.max(28, Math.min(40, height * 0.085));

/** An arrow one unit long that points up, head and shaft; `grow` makes its rim. */
function arrowShape(grow: number): Shape {
	const g = grow;
	const half: [number, number][] = [[0.42 + g * 1.9, 0.02 - g], [0.15 + g, 0.02 - g], [0.15 + g, -0.5 - g]];
	const shape = new Shape();
	shape.moveTo(0, 0.5 + g * 1.5);
	for (const [x, y] of half) shape.lineTo(x, y);
	for (const [x, y] of [...half].reverse()) shape.lineTo(-x, y);
	return shape.closePath() as Shape;
}

/**
 * A plain arrow on the screen edge towards an exit that's out of frame, flat to the screen so it is the
 * same arrow whichever way it points. No icon and no caption, so it never reads as a changed-room tell pin.
 */
export function buildExitPin(mats: ExitMaterials, target: () => Vector3): TellPin {
	const group = new Group();
	group.name = 'exit-pin';
	group.visible = false;
	const arrow = new Mesh(new ShapeGeometry(arrowShape(0)), mats.exitPin);
	arrow.renderOrder = 9;
	const rim = new Mesh(new ShapeGeometry(arrowShape(0.1)), mats.exitPinRim);
	rim.renderOrder = 8;
	arrow.add(rim);
	group.add(arrow);

	const spot = new Vector3();
	const ndc = new Vector3();
	const ray = new Raycaster();
	const plane = new Plane(new Vector3(0, 1, 0), -PIN_HEIGHT);
	const hit = new Vector3();
	const screen = new Vector2();
	const toward = new Vector3();
	const turn = new Quaternion();
	const point: PinAt = { x: 0, y: 0 };
	return {
		group,
		animate: (t) => {
			arrow.position.y = 0.12 * Math.sin(t * 4);
		},
		aim(camera: Camera, bottom?: number) {
			ndc.copy(target()).project(camera);
			const at = pinPoint(ndc, ndc.z > 1, bottom, point);
			// At the very edge of the frame the threshold is mostly cut off, so the arrow still shows.
			// Exits have no caption, so it never stacks on anything.
			if (at) at.captionOnly = false;
			return at;
		},
		place(at, camera, height = 0) {
			group.visible = false;
			if (!at) return;
			ray.setFromCamera(screen.set(at.x, at.y), camera);
			if (!ray.ray.intersectPlane(plane, hit)) return;
			group.position.copy(hit);
			turn.copy(camera.quaternion).invert();
			// `projectionMatrix[5]` is 1 / tan(half the view's angle).
			const deep = -toward.subVectors(hit, camera.position).applyQuaternion(turn).z;
			group.scale.setScalar(height > 0 ? (exitPinSize(height) / height) * ((2 * deep) / camera.projectionMatrix.elements[5]!) : 1);
			toward.subVectors(spot.copy(target()), hit).applyQuaternion(turn);
			group.quaternion.copy(camera.quaternion).multiply(turn.setFromAxisAngle(FACING, Math.atan2(-toward.x, toward.y)));
			group.visible = true;
		},
	};
}
