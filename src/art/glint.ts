import { AdditiveBlending, BoxGeometry, CylinderGeometry, GreaterDepth, Group, Mesh, MeshBasicMaterial, OctahedronGeometry } from 'three';

/** Shared across rooms, never disposed: two small materials for every glint in the game. */
const sparkMat = new MeshBasicMaterial({ color: 0xfff1b8, transparent: true, depthWrite: false, blending: AdditiveBlending });
const beamMat = new MeshBasicMaterial({ color: 0xffd36b, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.3 });

/**
 * The lantern moth's pair: drawn only where something stands in front, so a
 * glint behind a wall shows through it and one in plain view isn't doubled.
 */
export const sparkBehindMat = sparkMat.clone();
sparkBehindMat.depthFunc = GreaterDepth;
sparkBehindMat.opacity = 0.75;
export const beamBehindMat = beamMat.clone();
beamBehindMat.depthFunc = GreaterDepth;

/**
 * The detour prize's glint (QA H2): a turning four-point spark over the chest
 * and a faint shaft of light under it, tall enough to read from the doorway.
 * Shape and motion, not only colour, so it reads colour-safe too.
 * `behindWalls`: the reveal's version, seen only through what hides it.
 * `shaft`: the shaft of light, left out where it would hide what stands round the chest.
 */
export function buildGlint(behindWalls = false, shaft = true): { group: Group; animate(t: number, on: boolean): void } {
	const sparkM = behindWalls ? sparkBehindMat : sparkMat;
	const beamM = behindWalls ? beamBehindMat : beamMat;
	const group = new Group();
	group.name = behindWalls ? 'reveal-glint' : 'prize-glint';
	const spark = new Group();
	spark.position.y = 1.55;
	const core = new Mesh(new OctahedronGeometry(0.17), sparkM);
	const ray = (w: number, h: number, rz: number) => {
		const m = new Mesh(new BoxGeometry(w, h, 0.02), sparkM);
		m.rotation.z = rz;
		return m;
	};
	spark.add(core, ray(0.08, 1, 0), ray(0.08, 1, Math.PI / 2), ray(0.05, 0.55, Math.PI / 4), ray(0.05, 0.55, -Math.PI / 4));
	const beam = new Mesh(new CylinderGeometry(0.25, 0.42, 3, 10, 1, true), beamM);
	beam.position.y = 1.5;
	group.add(spark);
	if (shaft) group.add(beam);
	for (const m of [core, beam]) m.userData.noCutaway = true;
	if (behindWalls) {
		// After the walls it shows through, so their depth is already written.
		group.traverse((o) => {
			o.renderOrder = 10;
			o.userData.noCutaway = true;
		});
	}
	return {
		group,
		animate(t, on) {
			group.visible = on;
			if (!on) return;
			// A slow turn with a quick twinkle every couple of seconds.
			const twinkle = Math.max(0, Math.sin(t * 2.6)) ** 6;
			spark.rotation.y = t * 1.2;
			spark.scale.setScalar(0.85 + 0.55 * twinkle);
			spark.position.y = 1.55 + Math.sin(t * 1.7) * 0.06;
		},
	};
}
