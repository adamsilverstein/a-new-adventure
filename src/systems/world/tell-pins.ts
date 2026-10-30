import { t as tr } from '@core/strings';
import { ConeGeometry, Group, Mesh, Plane, Raycaster, Vector2, Vector3, type Camera } from 'three';
import type { WorldMaterials } from './materials';
import type { DoorTell } from './rooms';
import { captionSprite, tellIcon, type Animator } from './tells';

/** How far from the centre a pin sits, in normalised screen units: clear of the frame and the HUD corners. */
export const PIN_EDGE = { x: 0.86, y: 0.74 };
/** A tell this far inside the frame counts as on screen, so its pin hides. */
const ON_SCREEN = { x: 0.95, y: 0.92 };
/** Pins float at this height, so they sit over the room at a steady size. */
const PIN_HEIGHT = 1.5;

/**
 * Where a pin for a tell at normalised screen point `ndc` goes: null while the tell itself
 * is on screen, else the point where the line from the screen centre to it crosses the pin
 * box, so the pin sits on the edge in the tell's direction.
 */
export function pinPoint(ndc: { x: number; y: number }, behind = false): { x: number; y: number } | null {
	if (!behind && Math.abs(ndc.x) <= ON_SCREEN.x && Math.abs(ndc.y) <= ON_SCREEN.y) return null;
	// Behind the camera the projection flips; flip it back so the pin still points the right way.
	const x = behind ? -ndc.x : ndc.x;
	const y = behind ? -ndc.y : ndc.y;
	const s = Math.min(PIN_EDGE.x / Math.max(Math.abs(x), 1e-6), PIN_EDGE.y / Math.max(Math.abs(y), 1e-6));
	return { x: x * s, y: y * s };
}

export interface TellPin {
	group: Group;
	/** Place or hide the pin for this frame. */
	update(camera: Camera): void;
	animate: Animator;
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
		caption.scale.multiplyScalar(0.8);
		caption.position.y = -0.6;
		group.add(caption);
	}

	const ndc = new Vector3();
	const ray = new Raycaster();
	const plane = new Plane(new Vector3(0, 1, 0), -PIN_HEIGHT);
	const hit = new Vector3();
	const screen = new Vector2();
	return {
		group,
		animate: icon.animate,
		update(camera) {
			ndc.copy(target()).project(camera);
			// project() puts points behind the camera at z > 1.
			const at = pinPoint(ndc, ndc.z > 1);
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
			// The arrow sits on the door's side of the icon and points at the door.
			const yaw = Math.atan2(door.x - hit.x, door.z - hit.z);
			arrowHolder.rotation.y = yaw;
			arrow.position.set(0, 0, 0.6);
		},
	};
}
