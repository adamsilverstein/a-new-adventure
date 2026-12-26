import { Color, type DirectionalLight, Mesh, type MeshBasicMaterial, type Object3D, type PerspectiveCamera, type Scene, Vector3, type WebGLRenderer } from 'three';
import { LIGHT_NAMES } from '../lighting';
import { applyMood, ATMOSPHERE, installAtmosphere, MAX_GLOWS } from './atmosphere';
import { Beyond } from './beyond';
import { MOODS, type MoodName } from './moods';
import { AtmospherePost } from './post';

export type LookName = 'current' | 'painted' | 'grid' | 'clean';

/** Bake-off switchboard (#573): the same mood drawn four ways. */
export function createStage(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
	installAtmosphere();
	const post = new AtmospherePost(renderer);
	const beyond = new Beyond();
	let look: LookName = 'current';
	let base = 0;
	camera.layers.enable(1);
	const glows: { at: Vector3; reach: number; color: Color; seed: number }[] = [];

	const isFigure = (o: Object3D) => /^(heir|enemy:|guardian:|npc|villager)/.test(o.name);
	function tag(): void {
		scene.traverse((o) => {
			let figure = false;
			for (let p: Object3D | null = o; p; p = p.parent) if (isFigure(p)) figure = true;
			if (figure) o.layers.set(1);
			if ((o as { isLight?: boolean }).isLight) o.layers.enable(1);
			if (!(o instanceof Mesh)) return;
			for (const m of [o.material].flat()) {
				if (figure && !m.userData.figure) {
					m.userData.figure = true;
					m.needsUpdate = true;
				}
				if ((m as MeshBasicMaterial).isMeshBasicMaterial && m.transparent && m.fog) {
					m.fog = false;
					m.needsUpdate = true;
				}
			}
		});
	}

	return {
		set(name: LookName, mood: MoodName, half: { x: number; z: number }, lamps: { x: number; y: number; z: number; r: number; hex: number; k: number }[], gridWidth = 640) {
			look = name;
			const m = MOODS[mood];
			const sun = scene.getObjectByName(LIGHT_NAMES.sun) as DirectionalLight;
			if (name !== 'current') {
				const { azimuth, elevation } = m.sun;
				const flat = Math.cos(elevation) * 30;
				sun.position.set(Math.sin(azimuth) * flat, Math.sin(elevation) * 30, Math.cos(azimuth) * flat);
			}
			applyMood(scene, m, sun.position, sun.color, sun.intensity);
			ATMOSPHERE.atmRoom.value.set(half.x, half.z);
			beyond.setRoom(half.x, half.z);
			beyond.setColours(m.deep.low, m.deep.high, m.deep.tree);
			ATMOSPHERE.atmOn.value = name === 'current' ? 0 : 1;
			ATMOSPHERE.atmDither.value = name === 'painted' ? 1 : name === 'grid' ? 2 : 0;
			if (name === 'current') scene.remove(beyond.group);
			else scene.add(beyond.group);
			post.settings.grid = name === 'grid' ? gridWidth : 0;
			post.shaft.setHex(m.shaft.color).multiplyScalar(m.shaft.strength);
			post.grade.set(m.grade.saturation, m.grade.contrast, m.grade.vignette);
			post.glow = m.glow;
			post.shadeTint.setHex(m.ramp[0]).multiplyScalar(0.8);
			glows.length = 0;
			for (const l of lamps) glows.push({ at: new Vector3(l.x, l.y, l.z), reach: l.r, color: new Color(l.hex).multiplyScalar(l.k), seed: glows.length * 7.3 });
			tag();
		},
		time(t: number | null) {
			base = t ?? -1;
		},
		render(realDt: number): boolean {
			if (look === 'current') return false;
			ATMOSPHERE.atmTime.value = base >= 0 ? base : ATMOSPHERE.atmTime.value + realDt;
			const t = ATMOSPHERE.atmTime.value;
			for (let i = 0; i < MAX_GLOWS; i++) {
				const g = glows[i];
				if (!g) {
					ATMOSPHERE.atmGlowPos.value[i]!.w = 0;
					continue;
				}
				const flicker = 0.9 + 0.07 * Math.sin(t * 9 + g.seed) + 0.05 * Math.sin(t * 15.7 + g.seed * 2);
				ATMOSPHERE.atmGlowPos.value[i]!.set(g.at.x, g.at.y, g.at.z, g.reach);
				ATMOSPHERE.atmGlowColor.value[i]!.set(g.color.r, g.color.g, g.color.b).multiplyScalar(flicker);
			}
			// About three device pixels a cell, in halvings so the pattern never slides between sizes.
			const tall = renderer.domElement.height;
			const perMetre = tall / (2 * Math.tan((camera.fov * Math.PI) / 360) * 16.5);
			ATMOSPHERE.atmCell.value = 0.05 * 2 ** Math.round(Math.log2(2.6 / perMetre / 0.05));
			tag();
			post.render(scene, camera);
			return true;
		},
	};
}
