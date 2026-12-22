import { BufferGeometry, ConeGeometry, Float32BufferAttribute, IcosahedronGeometry, SphereGeometry } from 'three';
import { lumpy } from '../kit/parts';
import { Creature, tapered } from './shapes';

export interface CritterModel {
	/** Centred on the origin at a body radius of 1, facing +z: scale it to the critter's radius. */
	body: BufferGeometry;
	outline: BufferGeometry;
	/** Fore and hind wing in one flat piece, reaching out along +x from the shoulder. */
	wing: BufferGeometry;
}

const SHELL = 0x4a3a2e;
const BAND = 0xc89a3e;
const BAND_TOP = 0xe8c060;
const FUZZ = 0x7a6248;
const FUZZ_TIP = 0xc8ac7c;
const DARK = 0x1e1814;
const EYE = 0xa84a34;

/** The swarm critter: a fat, banded hornet with a needle held out in front. Kept light, since they come in packs. */
export function critterModel(seed = 5): CritterModel {
	const c = new Creature(seed);
	// Banded abdomen curling down behind.
	for (const [y, z, r, band] of [[0.02, -0.42, 0.66, true], [-0.04, -0.72, 0.6, false], [-0.14, -0.98, 0.47, true], [-0.26, -1.18, 0.31, false]] as const) {
		c.mass(new SphereGeometry(r, 9, 6), { color: band ? BAND : SHELL, top: band ? BAND_TOP : FUZZ, at: [0, y, z], scale: [1, 0.92, 0.7] });
	}
	// Furry thorax.
	c.mass(lumpy(new IcosahedronGeometry(0.62, 1), 0.06, seed), { color: SHELL, top: FUZZ, at: [0, 0.06, 0.15] });
	for (let i = 0; i < 22; i++) {
		const a = i * 2.4;
		const up = 0.1 + 0.85 * (i / 21);
		const flat = Math.sqrt(1 - up * up);
		c.detail(new ConeGeometry(0.1, 0.34, 3), { color: FUZZ, top: FUZZ_TIP, at: [Math.cos(a) * flat * 0.6, 0.06 + up * 0.58, 0.15 + Math.sin(a) * flat * 0.6], rot: [Math.sin(a) * flat * 1.4, 0, -Math.cos(a) * flat * 1.4] });
	}
	// Head: big eyes, feelers, jaws and the needle.
	c.mass(new IcosahedronGeometry(0.42, 1), { color: SHELL, top: BAND, at: [0, 0.04, 0.8] });
	c.mass(tapered([[0, -0.08, 1.05], [0, -0.13, 1.4], [0, -0.1, 1.75]], 0.13, 0.01, 4, 6), { color: DARK, top: BAND_TOP });
	for (const s of [-1, 1]) {
		c.detail(new SphereGeometry(0.21, 7, 5), { color: EYE, top: 0xf08a5a, at: [s * 0.27, 0.15, 0.95], scale: [0.75, 1.15, 0.9] });
		c.detail(tapered([[s * 0.12, 0.38, 0.95], [s * 0.25, 0.72, 1.15], [s * 0.42, 0.72, 1.45]], 0.045, 0.025, 4, 4), { color: DARK });
		c.detail(tapered([[s * 0.2, -0.16, 1.05], [s * 0.26, -0.24, 1.25], [s * 0.1, -0.26, 1.36]], 0.07, 0.01, 3, 4), { color: BAND });
		// Three dangling legs a side.
		for (const [z, back] of [[0.4, 0.2], [0.12, -0.05], [-0.16, -0.35]] as const) {
			c.detail(tapered([[s * 0.35, -0.3, z], [s * 0.72, -0.42, z + back * 0.5], [s * 0.62, -0.95, z + back]], 0.055, 0.015, 4, 4), { color: DARK, top: SHELL });
		}
	}
	return { ...c.build('art:critter', 0.17), wing: wing() };
}

/** Two teardrop wings with pale veins, as a flat vertex-coloured fan in the xz plane. */
function wing(): BufferGeometry {
	const pos: number[] = [];
	const col: number[] = [];
	for (const [length, width, sweep] of [[1.9, 0.42, -0.12], [1.25, 0.32, -0.62]] as const) {
		const at = (t: number): [number, number] => {
			const along = (1 - Math.cos(t * Math.PI * 2)) / 2;
			const x = along * length;
			const z = Math.sin(t * Math.PI * 2) * width * (0.35 + 0.65 * along);
			return [x * Math.cos(sweep) + z * Math.sin(sweep), x * Math.sin(sweep) - z * Math.cos(sweep)];
		};
		const steps = 14;
		for (let i = 0; i < steps; i++) {
			const [ax, az] = at(i / steps);
			const [bx, bz] = at((i + 1) / steps);
			pos.push(0, 0, 0, ax, 0, az, bx, 0, bz);
			// Alternate panes, so the veins read as facets of light.
			const k = i % 2 ? 1 : 0.72;
			for (let v = 0; v < 3; v++) col.push(k * 0.91, k * 0.96, k);
		}
	}
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
	geo.setAttribute('color', new Float32BufferAttribute(col, 3));
	return geo;
}
