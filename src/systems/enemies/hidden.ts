import { FrontSide, GreaterDepth, Mesh, ShaderMaterial, Color, type BufferGeometry } from 'three';

/** Height of the keelback with its boat on, and how wide it stands: what can hide a smaller enemy. */
const BOAT = { height: 2.3, halfWidth: 1.5 } as const;
/** Over every ground ring. */
const HIDDEN_ORDER = 3;

/** Draws a hull only where something stands in front of it: a strong rim, and a faint fill so the shape holds together. */
function throughMaterial(colour: number, fill: number): ShaderMaterial {
	return new ShaderMaterial({
		uniforms: { colour: { value: new Color(colour) }, fill: { value: fill } },
		vertexShader: `
			varying vec3 vNormal;
			varying vec3 vToEye;
			void main() {
				vec4 at = modelViewMatrix * vec4(position, 1.0);
				vNormal = normalMatrix * normal;
				vToEye = -at.xyz;
				gl_Position = projectionMatrix * at;
			}`,
		fragmentShader: `
			uniform vec3 colour;
			uniform float fill;
			varying vec3 vNormal;
			varying vec3 vToEye;
			void main() {
				float facing = abs(dot(normalize(vNormal), normalize(vToEye)));
				gl_FragColor = vec4(colour, mix(1.0, fill, smoothstep(0.45, 0.7, facing)));
				#include <colorspace_fragment>
			}`,
		side: FrontSide,
		transparent: true,
		depthFunc: GreaterDepth,
		depthWrite: false,
		toneMapped: false,
	});
}

const COOL = throughMaterial(0x7fd8ff, 0.12);
const RED = throughMaterial(0xff2a1a, 0.45);

/** The part of an enemy that shows through whatever hides it. `outline` is its shared hull. */
export function hiddenShape(outline: BufferGeometry): Mesh {
	// Hulls are built without normals: their own material doesn't need any.
	if (!outline.getAttribute('normal')) outline.computeVertexNormals();
	const mesh = new Mesh(outline, COOL);
	mesh.name = 'enemy:hidden';
	mesh.renderOrder = HIDDEN_ORDER;
	mesh.visible = false;
	mesh.userData.noCutaway = true;
	return mesh;
}

export function showHidden(shape: Mesh, on: boolean, winding: boolean): void {
	shape.visible = on;
	shape.material = winding ? RED : COOL;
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
