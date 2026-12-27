import { ATMOSPHERE, SCREEN_GLSL } from '@art/look/atmosphere';
import { type BufferGeometry, Color, CustomBlending, GreaterDepth, Group, Mesh, ShaderMaterial, type Sphere } from 'three';

/** Height of the keelback with its boat on, and how wide it stands: what can hide a smaller enemy. */
const BOAT = { height: 2.3, halfWidth: 1.5 } as const;
/** After the boat and all else solid, and before the heir, who draws at 1 (player/): it shows through the boat, never through them. */
const HIDDEN_ORDER = 0.5;
/** How far in front of its middle the shape's depth lies, as a share of its radius: past its own near side, short of a boat against it. */
const FRONT = 0.75;

/**
 * Draws a shape only where something stands in front of it, all at one depth: just in front of the
 * enemy, so its own body never counts. It writes that depth, so each pixel is drawn once and the
 * outline, drawn second, is left with the rim the body didn't cover.
 */
function throughMaterial(colour: number, opacity: number, { center, radius }: Sphere): ShaderMaterial {
	return new ShaderMaterial({
		uniforms: { colour: { value: new Color(colour) }, opacity: { value: opacity }, centre: { value: center }, front: { value: radius * FRONT }, atmPost: ATMOSPHERE.atmPost, atmScreen: ATMOSPHERE.atmScreen },
		vertexShader: `
			uniform vec3 centre;
			uniform float front;
			flat varying float depth;
			void main() {
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				vec4 middle = modelViewMatrix * vec4(centre, 1.0);
				middle.z += front * length(modelViewMatrix[1].xyz);
				vec4 plane = projectionMatrix * middle;
				depth = plane.z / plane.w * 0.5 + 0.5;
			}`,
		fragmentShader: `
			uniform vec3 colour;
			uniform float opacity;
			uniform float atmPost;
			uniform float atmScreen;
			${SCREEN_GLSL}
			flat varying float depth;
			void main() {
				// Exact, or rounding would let some pixels draw twice.
				gl_FragDepth = depth;
				// The painted light (#573) blends in linear colour, where the same share would let much more of a pale boat through.
				gl_FragColor = vec4(colour, mix(opacity, 1.0 - pow(1.0 - opacity, 2.2), atmPost));
				#include <colorspace_fragment>
				if (atmScreen > 0.5) gl_FragColor.rgb = atmSrgb(gl_FragColor.rgb);
			}`,
		// Blended, but sorted with the solid things: `transparent` would put it after the heir.
		blending: CustomBlending,
		depthFunc: GreaterDepth,
		toneMapped: false,
	});
}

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
		const at = outline.boundingSphere!;
		const look = (colour: number, fill: number, rim = colour): Look => ({ fill: throughMaterial(colour, fill, at), rim: throughMaterial(rim, 1, at) });
		looks.set(outline, (made = { cool: look(0x7fd8ff, 0.12), red: look(0xff2a1a, 0.5), pale: look(0xffb98a, 0.6, 0xfff0d0) }));
	}
	return made;
}

/** The part of an enemy that shows through whatever hides it. */
export interface HiddenShape {
	group: Group;
	/** Fill and rim. The rim's geometry has no normals, so three builds its shader apart from the fill's. */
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
	fill.renderOrder = HIDDEN_ORDER;
	rim.renderOrder = HIDDEN_ORDER + 0.1;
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
