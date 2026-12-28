import { lettered, signScale, TEXT } from '@art/caption';
import { crackShape, kit, scorchMark, siltBanks, vines } from '@art/kit/index';
import { PALETTE } from '@art/palette';
import { t as tr } from '@core/strings';
import type { DoorTell, WallSide } from './rooms';
import type { WorldMaterials } from './materials';
import type { ScreenBox } from './tell-pins';
import {
	BoxGeometry,
	CanvasTexture,
	CircleGeometry,
	ConeGeometry,
	Group,
	Mesh,
	type Material,
	PlaneGeometry,
	type BufferGeometry,
	OctahedronGeometry,
	RingGeometry,
	SphereGeometry,
	SRGBColorSpace,
	Sprite,
	SpriteMaterial,
	TorusGeometry,
	Vector3,
	type Camera,
} from 'three';

/** Per-frame animation hook; `t` is real seconds since the room was built. */
export type Animator = (t: number) => void;

/** Door-local placement (`x` along the door, height `y`, metres into the room `z`) of a tell's icon and caption. */
export interface TellAnchors {
	icon: { x: number; y: number; z: number };
	caption: { x: number; y: number; z: number };
}

/**
 * Where a door's tell floats: over the doorway on screen, so it reads as the door's sign and
 * never as a pad on the floor beside it (#208). The camera looks north and down, so height
 * shows as distance up the screen. A north door's icon hangs centred in front of the opening,
 * low enough to stay under the top of the view. An east or west door's tell moves along the
 * wall towards the camera, so its height doesn't lift it up the screen past the opening.
 * tests/door-tells.test.ts projects every tell through the real camera rig.
 */
export function tellAnchors(side: WallSide): TellAnchors {
	if (side === 'north') return { icon: { x: 0, y: 1.9, z: 0.9 }, caption: { x: 0, y: 0.9, z: 3.4 } };
	if (side === 'south') return { icon: { x: 0, y: 2.6, z: 1.8 }, caption: { x: 0, y: 2.1, z: 3 } };
	// Door-local +x runs south along an east wall and north along a west one (build.ts SIDE_YAW).
	const south = side === 'east' ? 1 : -1;
	return { icon: { x: south * 1.2, y: 2.6, z: 2.6 }, caption: { x: south * 1.2, y: 2.1, z: 3.4 } };
}

/**
 * Tells that leave the threshold floor bare, so their door keeps its exit light and stones
 * as well as the tell (#204). The rest mark the floor itself (water, scorch, cracks, rubble,
 * thicket), and the light would cover them (#199).
 */
export const BARE_THRESHOLD_TELLS: ReadonlySet<DoorTell['kind']> = new Set(['barricaded', 'cleared', 'mended']);

export interface TellVisual {
	group: Group;
	animate: Animator;
}

/**
 * Door tell for the room behind a door, built in door-local space: origin at
 * the threshold, +z into the current room, door opening 2 m wide along x.
 * Each kind differs in silhouette and motion, not just colour, and floats an
 * icon of its own shape above the frame so it reads from the camera.
 */
export function buildTell(tell: DoorTell, mats: WorldMaterials, fresh: boolean, side: WallSide = 'east'): TellVisual {
	const anchors = tellAnchors(side);
	const group = new Group();
	group.name = `tell:${tell.kind}`;
	const add = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Mesh => {
		const mesh = new Mesh(geo, mat);
		mesh.position.set(x, y, z);
		mesh.rotation.set(rx, ry, rz);
		mesh.castShadow = true;
		group.add(mesh);
		return mesh;
	};
	// Icon sits a little into the room and below the top of the frame, so north doors don't lose it off screen.
	const iconAnchor = new Group();
	iconAnchor.name = 'tell-icon-anchor';
	iconAnchor.position.set(anchors.icon.x, anchors.icon.y, anchors.icon.z);
	group.add(iconAnchor);
	const icon = tellIcon(tell.kind, mats);
	iconAnchor.add(icon.group);
	const animators: Animator[] = [icon.animate];
	/** A kit piece placed in door-local space. */
	const piece = (g: Group, x: number, y: number, z: number, rz = 0): Group => {
		g.position.set(x, y, z);
		g.rotation.z = rz;
		group.add(g);
		return g;
	};
	const stones = (at: readonly (readonly [number, number, number, number])[], seed: number, colour: number = PALETTE.stoneDark) => {
		const g = kit.stones({ at, seed, colour });
		group.add(g);
		return g;
	};

	switch (tell.kind) {
		case 'collapsed-floor': {
			// Sagging lintel, spilled rubble and cracks running out from the threshold.
			piece(kit.plank({ w: 2.4, h: 0.25, d: 0.4, seed: 3 }), 0.15, 2.35, 0.1, -0.25);
			stones(
				[
					[-0.6, 0.12, 0.6, 0.35],
					[0.3, 0.16, 0.9, 0.45],
					[0.8, 0.1, 0.4, 0.3],
					[-0.1, 0.09, 1.5, 0.25],
				],
				11,
			);
			for (const [x, len, a] of [
				[-0.5, 2.6, 0.4],
				[0.2, 3.6, -0.1],
				[0.7, 2.2, -0.6],
				[-0.1, 1.4, 0.9],
			] as const) {
				// Drawn up the page from the threshold, then laid on the floor.
				const run = [[0, 0], [0.12, len * 0.24], [-0.1, len * 0.5], [0.07, len * 0.76], [0, len]] as const;
				add(crackShape(run, 0.13, 0.02, Math.round(len * 10)), mats.crack, x, 0.012, 0, Math.PI / 2, 0, -a);
			}
			break;
		}
		case 'flooded': {
			// Water running under the door and well into the room, ripples travelling down it.
			const run = 4.5;
			add(new PlaneGeometry(2, run), mats.water, 0, 0.015, run / 2, -Math.PI / 2, 0, 0).receiveShadow = true;
			add(new CircleGeometry(1, 24, 0, Math.PI), mats.water, 0, 0.014, run, -Math.PI / 2, 0, Math.PI).receiveShadow = true;
			const rings = [0, 1, 2, 3].map(() => add(new RingGeometry(0.75, 0.85, 24), mats.ripple, 0, 0.025, 0, -Math.PI / 2, 0, 0));
			animators.push((t) => {
				rings.forEach((ring, i) => {
					const phase = (t * 0.35 + i / rings.length) % 1;
					ring.position.z = 0.5 + phase * run;
					ring.scale.setScalar(0.6 + phase * 1.2);
					ring.visible = phase < 0.95;
				});
			});
			break;
		}
		case 'opened-wall': {
			// The frame is gone: jagged broken masonry round a wider hole, bricks thrown into the room.
			for (const [x, y, w, h] of [
				[-1.35, 0.9, 0.5, 1.8],
				[1.4, 0.6, 0.5, 1.2],
				[-1.2, 2.2, 0.7, 0.5],
				[1.1, 2.5, 0.5, 0.35],
			] as const) {
				piece(kit.stoneWall({ w, d: 0.55, h, seed: Math.round(x * 10) + 20 }), x, y - h / 2, 0, x * 0.08);
			}
			stones(
				[
					[-0.8, 0.1, 0.8, 0.4],
					[0.5, 0.1, 1.2, 0.35],
					[1.2, 0.1, 0.7, 0.3],
					[-0.2, 0.1, 1.9, 0.32],
					[0.9, 0.1, 2.1, 0.28],
				],
				17,
				PALETTE.stone,
			);
			break;
		}
		case 'overgrown': {
			add(vines([-0.7, -0.1, 0.6], 2.4, 0.2, 7), mats.vine, 0, 0, 0.2);
			// Leafy clumps creeping over the frame and across the threshold.
			piece(kit.thicket({ w: 2.6, d: 0.5, h: 0.6, seed: 5 }), 0, 2.3, 0.2);
			piece(kit.thicket({ w: 1.6, d: 0.9, h: 0.5, seed: 6 }), -0.4, 0, 0.7);
			break;
		}
		case 'scorched': {
			add(scorchMark(1.4, 5), mats.scorch, 0, 0.014, 0.6);
			// Off the chevrons, which drift out through the middle.
			group.add(kit.cinders({ at: [[-1.02, 0.55], [0.95, 1.05], [-0.72, 1.45], [1.12, 0.4]], seed: 6 }));
			break;
		}
		case 'barricaded': {
			// Spare boards propped against the wall either side: the room behind was boarded up, but
			// boards across this opening would read as a barred door (#204).
			// Two wide boards a side, so they still read from across the room (#249 review).
			for (const [side, seed] of [[-1, 7], [1, 8]] as const) {
				piece(kit.plank({ w: 2.4, h: 0.36, seed }), side * 1.55, 1.15, 0.25, -side * 1.25);
				piece(kit.plank({ w: 2.1, h: 0.36, seed: seed + 10 }), side * 1.85, 1.0, 0.35, -side * 1.35);
			}
			break;
		}
		case 'cleared': {
			// A sawn stump beside the threshold and a short stack of cut logs: someone worked here.
			piece(kit.stump({ w: 0.8, h: 0.4, seed: 9 }), -1.5, 0, 0.7);
			piece(kit.billets({ seed: 4 }), 1.5, 0, 0.68);
			break;
		}
		case 'mended': {
			// New boards stacked beside the threshold and a mallet left on them: someone mended what was broken.
			[0, 0.08, -0.05].forEach((ry, i) => {
				piece(kit.plank({ w: 1.1, h: 0.08, d: 0.3, seed: 11 + i }), -1.55, 0.05 + i * 0.1, 0.7).rotation.y = Math.PI / 2 + ry;
			});
			piece(kit.mallet(), 1.5, 0, 0.6);
			break;
		}
		case 'silted': {
			// Low banks of silt washed over the threshold where the water fell back.
			add(
				siltBanks(
					[
						[-0.5, 0.45, 0.9, 0.5],
						[0.45, 0.8, 0.8, 0.45],
						[0.05, 0.25, 0.6, 0.3],
					],
					0.075,
					4,
				),
				mats.silt,
				0,
				0,
				0,
			).castShadow = false;
			// Pebbles the river dropped with it.
			stones(
				[
					[-1.05, 0.07, 0.7, 0.13],
					[-0.86, 0.06, 0.86, 0.09],
					[0.98, 0.07, 1.05, 0.12],
				],
				23,
				PALETTE.stone,
			);
			break;
		}
	}

	// A tell that changed this generation pulses; older ones sit still.
	// Upright and turned to the camera by build.ts, so it reads as a badge on the icon, never a ring on the floor (#208).
	const halo = new Mesh(new TorusGeometry(0.5, 0.04, 6, 24), mats.tellIcon);
	halo.name = 'tell-halo';
	halo.visible = fresh;
	iconAnchor.add(halo);
	animators.push((t) => {
		if (fresh) halo.scale.setScalar(1 + ((t * 1.2) % 1) * 0.6);
	});
	iconAnchor.traverse((o) => {
		if (!(o instanceof Mesh)) return;
		o.material = mats.tellIconOverlay;
		o.renderOrder = 9;
		o.castShadow = false;
	});

	const caption = captionSprite(tr(tell.label));
	if (caption) {
		// Inward from the door and low, so it stays on screen at the room's edges and under the top of the view.
		caption.position.set(anchors.caption.x, anchors.caption.y, anchors.caption.z);
		caption.visible = false;
		caption.name = 'tell-caption';
		group.add(caption);
	}

	return {
		group,
		animate: (t) => {
			for (const a of animators) a(t);
		},
	};
}

/** Floating shape that names a tell kind without words or colour: on doors and on the village signpost. */
export function tellIcon(kind: DoorTell['kind'], mats: WorldMaterials): TellVisual {
	const group = new Group();
	group.name = `tell-icon:${kind}`;
	const shape = new Group();
	group.add(shape);
	const part = (geo: BufferGeometry) => {
		const m = new Mesh(geo, mats.tellIcon);
		shape.add(m);
		return m;
	};
	let animate: Animator = () => {};
	switch (kind) {
		case 'collapsed-floor': {
			part(new ConeGeometry(0.3, 0.55, 4)).rotation.x = Math.PI;
			animate = (t) => (shape.position.y = -((t * 0.8) % 1) * 0.25);
			break;
		}
		case 'flooded': {
			part(new SphereGeometry(0.22, 12, 8));
			part(new ConeGeometry(0.155, 0.32, 12)).position.y = 0.22;
			animate = (t) => (shape.position.y = Math.sin(t * 3) * 0.08);
			break;
		}
		case 'opened-wall': {
			part(new BoxGeometry(0.32, 0.32, 0.32)).position.set(-0.2, 0.08, 0);
			const b = part(new BoxGeometry(0.32, 0.32, 0.32));
			b.position.set(0.2, -0.1, 0);
			b.rotation.z = 0.5;
			animate = (t) => (b.position.x = 0.2 + Math.abs(Math.sin(t * 2.5)) * 0.15);
			break;
		}
		case 'overgrown':
			part(new OctahedronGeometry(0.3));
			animate = (t) => (shape.rotation.y = t);
			break;
		case 'scorched':
			part(new ConeGeometry(0.25, 0.6, 3));
			animate = (t) => shape.scale.setScalar(1 + Math.sin(t * 8) * 0.08);
			break;
		case 'barricaded':
			part(new TorusGeometry(0.22, 0.07, 6, 4));
			break;
		case 'cleared': {
			// An axe: a handle and a wedge head that chops.
			part(new BoxGeometry(0.07, 0.6, 0.07));
			const head = part(new ConeGeometry(0.16, 0.3, 3));
			head.position.set(0.12, 0.22, 0);
			head.rotation.z = -Math.PI / 2;
			animate = (t) => (shape.rotation.z = Math.max(0, Math.sin(t * 3)) * 0.6);
			break;
		}
		case 'mended': {
			// A mallet that taps.
			part(new BoxGeometry(0.07, 0.55, 0.07));
			part(new BoxGeometry(0.34, 0.18, 0.18)).position.y = 0.3;
			animate = (t) => (shape.rotation.z = -Math.abs(Math.sin(t * 3.2)) * 0.5);
			break;
		}
		case 'silted': {
			// Three flat layers settling on each other.
			const layers = [0, 1, 2].map((i) => {
				const m = part(new BoxGeometry(0.55 - i * 0.12, 0.08, 0.3));
				m.position.y = -0.15 + i * 0.13;
				return m;
			});
			animate = (t) => layers.forEach((m, i) => (m.position.y = -0.15 + i * (0.11 + Math.abs(Math.sin(t * 1.6)) * 0.04)));
			break;
		}
	}
	return { group, animate };
}

const middle = new Vector3();
/** Where a caption is on screen, or null where part of it is out of the picture: cut off at the edge it reads as something else. */
export function captionBox(caption: Sprite, camera: Camera): ScreenBox | null {
	const size = camera.projectionMatrix.elements;
	const depth = -caption.getWorldPosition(middle).applyMatrix4(camera.matrixWorldInverse).z;
	if (depth <= 0) return null;
	middle.applyMatrix4(camera.projectionMatrix);
	const w = (caption.scale.x / 2) * (size[0]! / depth);
	const h = (caption.scale.y / 2) * (size[5]! / depth);
	if (Math.abs(middle.x) + w > 1 || Math.abs(middle.y) + h > 1) return null;
	return { x0: middle.x - w, x1: middle.x + w, y0: middle.y - h, y1: middle.y + h };
}

/** Where a caption at `home`, in its parent's space, goes to have its whole width in the picture: written to `out`. */
export function slideIn(caption: Sprite, home: Vector3, camera: Camera, out: Vector3): Vector3 {
	const parent = caption.parent;
	out.copy(home);
	if (!parent) return out;
	parent.updateWorldMatrix(true, false);
	parent.localToWorld(out).applyMatrix4(camera.matrixWorldInverse);
	const depth = -out.z;
	if (depth <= 0) return out.copy(home);
	const room = Math.max(0, (CAPTION_EDGE * depth) / camera.projectionMatrix.elements[0]! - caption.scale.x / 2);
	out.x = Math.max(-room, Math.min(room, out.x));
	return parent.worldToLocal(out.applyMatrix4(camera.matrixWorld));
}

/** Words stay this far inside the frame, in normalised screen units. */
export const CAPTION_EDGE = 0.98;

/** A door caption's height in metres, and its letters'. */
const CAPTION = { h: 0.6, letter: 0.3 };

/** Text sprite for a tell caption, or null without a DOM (unit tests). */
export function captionSprite(text: string): Sprite | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	const g = canvas.getContext('2d');
	if (!g) return null;
	const font = `700 64px ${TEXT}`;
	const map = new CanvasTexture(canvas);
	map.colorSpace = SRGBColorSpace;
	const sprite = new Sprite(new SpriteMaterial({ map, depthTest: false, toneMapped: false, fog: false }));
	lettered(() => {
		g.font = font;
		// Size the canvas to the text so long captions aren't cut; 128 px of canvas is 0.6 m of sprite.
		canvas.width = Math.ceil(g.measureText(text).width) + 56;
		canvas.height = 128;
		g.fillStyle = '#1b1524';
		g.fillRect(0, 0, canvas.width, canvas.height);
		g.fillStyle = '#ffeedd';
		g.font = font;
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		g.fillText(text, canvas.width / 2, canvas.height / 2);
		// A texture keeps the size it was first drawn at until it is let go.
		map.dispose();
		map.needsUpdate = true;
		sprite.userData.size = { w: (canvas.width / canvas.height) * CAPTION.h, h: CAPTION.h };
		sprite.scale.set(sprite.userData.size.w, sprite.userData.size.h, 1);
	});
	sprite.renderOrder = 10;
	// Tests find captions, and read their words, by this.
	sprite.userData.caption = text;
	// Captions are decoration: keep them out of raycasts (camera/ cutaway rays carry no camera, which Sprite.raycast needs).
	sprite.raycast = () => {};
	return sprite;
}

/** How much larger than life a caption drawn at `scale` of its own size has to be to be read on this screen. */
export function captionScale(caption: Sprite, scale: number, camera: Camera, height: number, textScale: number): number {
	const { w, h } = caption.userData.size as { w: number; h: number };
	return signScale(caption, { w: w * scale, h: h * scale }, CAPTION.letter * scale, camera, height, textScale);
}

/** Draw a door's caption large enough to read, before it is placed clear of the heir. */
export function sizeCaption(caption: Sprite, camera: Camera, height: number, textScale: number): void {
	const { w, h } = caption.userData.size as { w: number; h: number };
	const k = captionScale(caption, 1, camera, height, textScale);
	caption.scale.set(w * k, h * k, 1);
}
