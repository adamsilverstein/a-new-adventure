import { t as tr } from '@core/strings';
import type { DoorTell } from './rooms';
import type { WorldMaterials } from './materials';
import {
	BoxGeometry,
	CanvasTexture,
	CircleGeometry,
	ConeGeometry,
	CylinderGeometry,
	Group,
	Mesh,
	type Material,
	type BufferGeometry,
	OctahedronGeometry,
	RingGeometry,
	SphereGeometry,
	Sprite,
	SpriteMaterial,
	TorusGeometry,
} from 'three';

/** Per-frame animation hook; `t` is real seconds since the room was built. */
export type Animator = (t: number) => void;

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
export function buildTell(tell: DoorTell, mats: WorldMaterials, fresh: boolean): TellVisual {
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
	const icon = new Group();
	icon.position.set(0, 3.4, 0.2);
	group.add(icon);
	const animators: Animator[] = [];

	switch (tell.kind) {
		case 'collapsed-floor': {
			// Sagging lintel, spilled rubble and cracks running out from the threshold.
			add(new BoxGeometry(2.4, 0.25, 0.4), mats.doorFrame, 0.15, 2.35, 0.1, 0, 0, -0.25);
			for (const [x, z, s] of [
				[-0.6, 0.6, 0.35],
				[0.3, 0.9, 0.45],
				[0.8, 0.4, 0.3],
				[-0.1, 1.5, 0.25],
			] as const) {
				add(new BoxGeometry(s, s * 0.7, s), mats.rubble, x, s * 0.35, z, 0.3, x, 0.2);
			}
			for (const [x, len, a] of [
				[-0.5, 1.6, 0.4],
				[0.2, 2.2, -0.1],
				[0.7, 1.3, -0.6],
			] as const) {
				add(new BoxGeometry(0.06, 0.02, len), mats.crack, x + Math.sin(a) * len * 0.5, 0.012, len * 0.5, 0, a, 0);
			}
			const cone = new Mesh(new ConeGeometry(0.3, 0.55, 4), mats.tellIcon);
			cone.rotation.x = Math.PI;
			icon.add(cone);
			animators.push((t) => {
				icon.position.y = 3.4 - ((t * 0.8) % 1) * 0.25;
			});
			break;
		}
		case 'flooded': {
			// Water seeping under the door, rippling outwards.
			const pool = add(new CircleGeometry(1.6, 24, 0, Math.PI), mats.water, 0, 0.015, 0, -Math.PI / 2, 0, 0);
			pool.receiveShadow = true;
			const rings = [0, 1, 2].map(() => add(new RingGeometry(0.9, 1, 24, 1, 0, Math.PI), mats.ripple, 0, 0.025, 0, -Math.PI / 2, 0, 0));
			const drop = new Group();
			drop.add(new Mesh(new SphereGeometry(0.22, 12, 8), mats.tellIcon));
			const tip = new Mesh(new ConeGeometry(0.155, 0.32, 12), mats.tellIcon);
			tip.position.y = 0.22;
			drop.add(tip);
			icon.add(drop);
			animators.push((t) => {
				rings.forEach((ring, i) => {
					const phase = (t * 0.6 + i / rings.length) % 1;
					ring.scale.setScalar(0.3 + phase * 1.4);
					(ring.material as Material).opacity = 0.8;
					ring.visible = phase < 0.92;
				});
				icon.position.y = 3.4 + Math.sin(t * 3) * 0.08;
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
				add(new BoxGeometry(w, h, 0.55), mats.wall, x, y, 0, 0, 0, x * 0.08);
			}
			for (const [x, z, r] of [
				[-0.8, 0.8, 0.5],
				[0.5, 1.2, 1.2],
				[1.2, 0.7, 2],
				[-0.2, 1.9, 0.9],
				[0.9, 2.1, 0.2],
			] as const) {
				add(new BoxGeometry(0.4, 0.2, 0.25), mats.rubble, x, 0.1, z, 0, r, 0);
			}
			const a = new Mesh(new BoxGeometry(0.32, 0.32, 0.32), mats.tellIcon);
			const b = a.clone();
			a.position.set(-0.2, 0.08, 0);
			b.position.set(0.2, -0.1, 0);
			b.rotation.z = 0.5;
			icon.add(a, b);
			animators.push((t) => {
				b.position.x = 0.2 + Math.abs(Math.sin(t * 2.5)) * 0.15;
			});
			break;
		}
		case 'overgrown': {
			for (const x of [-0.7, -0.1, 0.6]) add(new CylinderGeometry(0.06, 0.04, 2.2, 6), mats.vine, x, 1.3, 0.2, 0, 0, x * 0.3);
			icon.add(new Mesh(new OctahedronGeometry(0.3), mats.tellIcon));
			animators.push((t) => (icon.rotation.y = t));
			break;
		}
		case 'scorched': {
			add(new CircleGeometry(1.4, 20), mats.scorch, 0, 0.014, 0.6, -Math.PI / 2, 0, 0);
			icon.add(new Mesh(new ConeGeometry(0.25, 0.6, 3), mats.tellIcon));
			animators.push((t) => icon.scale.setScalar(1 + Math.sin(t * 8) * 0.08));
			break;
		}
		case 'barricaded': {
			add(new BoxGeometry(2.6, 0.22, 0.12), mats.barricade, 0, 1.2, 0.3, 0, 0, 0.6);
			add(new BoxGeometry(2.6, 0.22, 0.12), mats.barricade, 0, 1.2, 0.3, 0, 0, -0.6);
			icon.add(new Mesh(new TorusGeometry(0.22, 0.07, 6, 4), mats.tellIcon));
			break;
		}
	}

	// A tell that changed this generation pulses; older ones sit still.
	const halo = new Mesh(new TorusGeometry(0.5, 0.04, 6, 24), mats.tellIcon);
	halo.rotation.x = Math.PI / 2;
	halo.visible = fresh;
	icon.add(halo);
	animators.push((t) => {
		if (fresh) halo.scale.setScalar(1 + ((t * 1.2) % 1) * 0.6);
	});

	const caption = captionSprite(tr(tell.label));
	if (caption) {
		caption.position.set(0, 4.1, 0.2);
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

/** Text sprite for a tell caption, or null without a DOM (unit tests). */
function captionSprite(text: string): Sprite | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 96;
	const g = canvas.getContext('2d');
	if (!g) return null;
	g.fillStyle = 'rgba(16, 14, 18, 0.75)';
	g.fillRect(0, 0, canvas.width, canvas.height);
	g.fillStyle = '#f2efe6';
	g.font = '600 40px system-ui, sans-serif';
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.fillText(text, canvas.width / 2, canvas.height / 2);
	const sprite = new Sprite(new SpriteMaterial({ map: new CanvasTexture(canvas), depthTest: false }));
	sprite.scale.set(3.2, 0.6, 1);
	sprite.renderOrder = 10;
	// Captions are decoration: keep them out of raycasts (camera/ cutaway rays carry no camera, which Sprite.raycast needs).
	sprite.raycast = () => {};
	return sprite;
}
