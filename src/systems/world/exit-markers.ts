import {
	AdditiveBlending,
	CircleGeometry,
	ConeGeometry,
	CylinderGeometry,
	DataTexture,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	Plane,
	PlaneGeometry,
	Raycaster,
	Vector2,
	Vector3,
	type Camera,
} from 'three';
import { PALETTE } from '@art/palette';
import { pinPoint, type TellPin } from './tell-pins';
import type { Animator } from './tells';

/** Warm lamplight for exits; colour-safe swaps it for white, so exits read by value alone. */
export const EXIT_GLOW = { warm: PALETTE.sun, safe: 0xffffff } as const;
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
	return {
		/** A soft pool of light on the threshold floor. */
		exitGlow: new MeshBasicMaterial({ color: EXIT_GLOW.warm, map: falloff, transparent: true, opacity: 0.55, depthWrite: false, blending: AdditiveBlending }),
		/** Path stones leading in from the doorway, lit from within. */
		exitStone: new MeshStandardMaterial({ color: PALETTE.cobble, emissive: EXIT_GLOW.warm, emissiveIntensity: 0.35, roughness: 0.9 }),
		/** Torch posts. */
		exitPost: new MeshStandardMaterial({ color: PALETTE.timberDark, roughness: 0.9 }),
		/** Torch flames. */
		exitFlame: new MeshBasicMaterial({ color: EXIT_GLOW.warm }),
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
	mats.exitStone.emissive.setHex(c);
	mats.exitFlame.color.setHex(c);
	mats.exitPin.color.setHex(colourSafe ? EXIT_PIN.safe : EXIT_PIN.warm);
}

/**
 * The lit threshold just inside a door, in the door's local frame (+z into the
 * room, x along the wall): a pool of light, and path stones outdoors or a pair
 * of torches indoors, so every exit reads from anywhere in the room. Without
 * `floor` it leaves the threshold bare, for a door tell's own floor marks (#199).
 */
export function buildExitMarker(width: number, style: ExitStyle, mats: ExitMaterials, seed: number, floor = true): { group: Group; anchor: Group; animate: Animator } {
	const group = new Group();
	group.name = 'exit-marker';
	const pool = floor ? new Mesh(new PlaneGeometry(width + 1.4, 3.2), mats.exitGlow) : null;
	if (pool) {
		pool.name = 'exit-floor';
		pool.rotation.x = -Math.PI / 2;
		pool.position.set(0, 0.03, 1.1);
		pool.renderOrder = 2;
		group.add(pool);
	}
	if (style === 'indoor') {
		for (const side of [-1, 1]) {
			const torch = new Group();
			torch.position.set(side * (width / 2 + 0.35), 0, 0.3);
			const post = new Mesh(new CylinderGeometry(0.06, 0.08, 1.5, 6), mats.exitPost);
			post.position.y = 0.75;
			const flame = new Mesh(new ConeGeometry(0.17, 0.45, 6), mats.exitFlame);
			flame.position.y = 1.72;
			const halo = new Mesh(new PlaneGeometry(1.1, 1.1), mats.exitGlow);
			halo.position.y = 1.7;
			halo.rotation.x = -0.9;
			halo.renderOrder = 2;
			flame.name = 'exit-flame';
			torch.add(post, flame, halo);
			group.add(torch);
		}
	} else if (floor) {
		// Three stones stepping in from the sill, a little off a straight line.
		let s = seed;
		const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
		for (let i = 0; i < 3; i++) {
			const r = (style === 'forest' ? 0.26 : 0.3) + rand() * 0.06;
			const stone = new Mesh(new CircleGeometry(r, 7), mats.exitStone);
			stone.rotation.set(-Math.PI / 2, 0, rand() * Math.PI);
			stone.position.set((i % 2 ? 1 : -1) * 0.22 + (rand() - 0.5) * 0.1, 0.035, 0.55 + i * 0.75);
			stone.receiveShadow = true;
			stone.name = 'exit-floor';
			group.add(stone);
		}
	}
	// What the edge arrow aims at and what e2e checks is in frame: the threshold, at knee height.
	const anchor = new Group();
	anchor.name = 'exit-anchor';
	anchor.position.set(0, 0.5, 1.1);
	group.add(anchor);
	const phase = (seed % 1000) / 160;
	return {
		group,
		anchor,
		// A slow breath, so the glow catches the eye without flickering.
		animate: (t) => {
			pool?.scale.setScalar(1 + 0.04 * Math.sin(t * 1.8 + phase));
		},
	};
}

/** Pins float at this height, like the door-tell pins. */
const PIN_HEIGHT = 1.5;

/**
 * A plain arrow on the screen edge towards an exit that's out of frame. No icon
 * and no caption, so it never reads as a changed-room tell pin.
 */
export function buildExitPin(mats: ExitMaterials, target: () => Vector3, door: { x: number; z: number }): TellPin {
	const group = new Group();
	group.name = 'exit-pin';
	group.visible = false;
	const arrow = new Mesh(new ConeGeometry(0.28, 0.7, 3), mats.exitPin);
	arrow.renderOrder = 9;
	// Cone points up its y axis; lay it flat along +z, then yaw the holder at the door.
	arrow.rotation.x = Math.PI / 2;
	const rim = new Mesh(arrow.geometry, mats.exitPinRim);
	rim.renderOrder = 8;
	rim.scale.setScalar(1.3);
	arrow.add(rim);
	const holder = new Group();
	holder.add(arrow);
	group.add(holder);

	const ndc = new Vector3();
	const ray = new Raycaster();
	const plane = new Plane(new Vector3(0, 1, 0), -PIN_HEIGHT);
	const hit = new Vector3();
	const screen = new Vector2();
	return {
		group,
		animate: (t) => {
			arrow.position.z = 0.1 * Math.sin(t * 4);
		},
		aim(camera: Camera) {
			ndc.copy(target()).project(camera);
			const at = pinPoint(ndc, ndc.z > 1);
			// At the very edge of the frame the threshold is mostly cut off, so the arrow still shows.
			// Exits have no caption, so it never stacks on anything.
			return at && { x: at.x, y: at.y };
		},
		place(at, camera) {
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
			holder.rotation.y = Math.atan2(door.x - hit.x, door.z - hit.z);
		},
	};
}
