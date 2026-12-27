import { ATMOSPHERE } from '@art/look/atmosphere';
import { AdditiveBlending, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Scene } from 'three';
import type { Vec3 } from '@core/types';

/** Firelight spilling from the family house's door while the fire is lit for this heir: the offer, without a word. */
export interface HomeGlow {
	update(lit: boolean, realDt: number): void;
	dispose(): void;
}

const FADE_S = 1.2;
const STRENGTH = 0.75;
/** Redder than the fire: added to grass, it comes out as firelight and not as lime. */
const LIGHT = 0xff4a12;
/** Times that where the painted light is on (#573): it is added before the tone map there, where the red alone would show. */
const PAINTED = [2.6, 12, 12] as const;

/** A plane that is bright at one end and gone at the other and at its sides. */
function fan(width: number, length: number): PlaneGeometry {
	const geo = new PlaneGeometry(width, length, 6, 6);
	const pos = geo.getAttribute('position');
	const col = new Float32Array(pos.count * 3);
	const c = new Color();
	for (let i = 0; i < pos.count; i++) {
		const along = 0.5 - pos.getY(i) / length;
		const across = Math.abs(pos.getX(i) / width) * 2;
		c.set(LIGHT).multiplyScalar((1 - along) ** 1.5 * (1 - across ** 2));
		col.set([c.r, c.g, c.b], i * 3);
		// Narrow at the door, wide in the yard.
		pos.setX(i, pos.getX(i) * (0.55 + 0.45 * along));
	}
	geo.setAttribute('color', new Float32BufferAttribute(col, 3));
	return geo;
}

export function createHomeGlow(scene: Scene, door: Vec3): HomeGlow {
	const mat = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false });
	const root = new Group();
	root.name = 'home-glow';
	const spill = new Mesh(fan(2.3, 3), mat);
	spill.rotation.x = -Math.PI / 2;
	spill.position.set(door.x, 0.04, door.z + 1.15);
	root.add(spill);
	root.visible = false;
	scene.add(root);
	let level = 0;
	let t = 0;
	return {
		update(lit, realDt) {
			t += realDt;
			level = Math.min(1, Math.max(0, level + (lit ? realDt : -realDt) / FADE_S));
			root.visible = level > 0;
			if (ATMOSPHERE.atmPost.value > 0) mat.color.setRGB(...PAINTED);
			else mat.color.setRGB(1, 1, 1);
			mat.opacity = level * STRENGTH * (1 + 0.08 * Math.sin(t * 5.3) + 0.05 * Math.sin(t * 11.7));
		},
		dispose() {
			scene.remove(root);
			spill.geometry.dispose();
			mat.dispose();
		},
	};
}
