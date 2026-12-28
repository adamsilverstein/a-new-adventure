import { THROUGH_ORDER, throughMaterial } from '@art/through';
import { type BufferGeometry, Group, Mesh, type ShaderMaterial } from 'three';

/** Height of the keelback with its boat on, and how wide it stands: what can hide a smaller enemy. */
const BOAT = { height: 2.3, halfWidth: 1.5 } as const;
/** How far in front of its middle the shape's depth lies, as a share of its radius: past its own near side, short of a boat against it. */
const FRONT = 0.75;

interface Look {
	fill: ShaderMaterial;
	rim: ShaderMaterial;
}

/** Quiet, winding up, and winding up in the colour-safe setting: red on a brown boat is one grey without its hue. */
interface Looks {
	cool: Look;
	red: Look;
	pale: Look;
}

/** Shared per model, like its geometry. */
const looks = new WeakMap<BufferGeometry, Looks>();

function looksFor(outline: BufferGeometry): Looks {
	let made = looks.get(outline);
	if (!made) {
		outline.computeBoundingSphere();
		const { center, radius } = outline.boundingSphere!;
		const through = (colour: number, opacity: number) => throughMaterial(colour, opacity, center, radius * FRONT);
		const look = (colour: number, fill: number, rim = colour): Look => ({ fill: through(colour, fill), rim: through(rim, 1) });
		looks.set(outline, (made = { cool: look(0x7fd8ff, 0.12), red: look(0xff2a1a, 0.5), pale: look(0xffb98a, 0.6, 0xfff0d0) }));
	}
	return made;
}

/** The part of an enemy that shows through whatever hides it. */
export interface HiddenShape {
	group: Group;
	/** Fill and rim. */
	hulls: Mesh[];
	show(on: boolean, winding: boolean, colourSafe?: boolean): void;
}

export function hiddenShape(model: { body: BufferGeometry; outline: BufferGeometry }): HiddenShape {
	const { cool, red, pale } = looksFor(model.outline);
	const group = new Group();
	group.name = 'enemy:hidden';
	group.visible = false;
	const fill = new Mesh(model.body, cool.fill);
	const rim = new Mesh(model.outline, cool.rim);
	fill.renderOrder = THROUGH_ORDER;
	rim.renderOrder = THROUGH_ORDER + 0.1;
	for (const m of [fill, rim]) m.userData.noCutaway = true;
	group.add(fill, rim);
	return {
		group,
		hulls: [fill, rim],
		show(on, winding, colourSafe = false) {
			group.visible = on;
			const look = !winding ? cool : colourSafe ? pale : red;
			fill.material = look.fill;
			rim.material = look.rim;
		},
	};
}

interface Spot {
	x: number;
	z: number;
}

/** Whether a tank's boat may stand between the camera and an enemy. The depth test settles it pixel by pixel. */
export function behindBoat(enemy: Spot, tank: Spot, camera: { x: number; y: number; z: number }): boolean {
	// The sight line clears the boat's top this far along the ground.
	const share = Math.min(1, BOAT.height / Math.max(BOAT.height, camera.y));
	const dx = (camera.x - enemy.x) * share;
	const dz = (camera.z - enemy.z) * share;
	const tx = tank.x - enemy.x;
	const tz = tank.z - enemy.z;
	const along = (tx * dx + tz * dz) / (dx * dx + dz * dz || 1);
	if (along <= 0) return false;
	const k = Math.min(1, along);
	return Math.hypot(tx - dx * k, tz - dz * k) < BOAT.halfWidth;
}
