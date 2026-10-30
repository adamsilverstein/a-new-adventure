import { AdditiveBlending, BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, OctahedronGeometry } from 'three';

/** Shared across rooms, never disposed: two small materials for every glint in the game. */
const sparkMat = new MeshBasicMaterial({ color: 0xfff1b8, transparent: true, depthWrite: false, blending: AdditiveBlending });
const beamMat = new MeshBasicMaterial({ color: 0xffd36b, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.18 });

/**
 * The detour prize's glint (QA H2): a turning four-point spark over the chest
 * and a faint shaft of light under it, tall enough to read from the doorway.
 * Shape and motion, not only colour, so it reads colour-safe too.
 */
export function buildGlint(): { group: Group; animate(t: number, on: boolean): void } {
	const group = new Group();
	group.name = 'prize-glint';
	const spark = new Group();
	spark.position.y = 1.55;
	const core = new Mesh(new OctahedronGeometry(0.13), sparkMat);
	const ray = (w: number, h: number, rz: number) => {
		const m = new Mesh(new BoxGeometry(w, h, 0.02), sparkMat);
		m.rotation.z = rz;
		return m;
	};
	spark.add(core, ray(0.06, 0.7, 0), ray(0.06, 0.7, Math.PI / 2), ray(0.04, 0.4, Math.PI / 4), ray(0.04, 0.4, -Math.PI / 4));
	const beam = new Mesh(new CylinderGeometry(0.22, 0.38, 2.4, 10, 1, true), beamMat);
	beam.position.y = 1.2;
	group.add(spark, beam);
	for (const m of [core, beam]) m.userData.noCutaway = true;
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
