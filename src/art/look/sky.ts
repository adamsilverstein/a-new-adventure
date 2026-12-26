import type { AirLevel } from '@core/quality';
import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { airMood, airRoom, airStill, holdAir, stepAir } from './air';
import { ATMOSPHERE, installAtmosphere } from './atmosphere';
import { Beyond } from './beyond';
import { Motes } from './motes';
import { AtmospherePost, canPost } from './post';

/** Draws the game's frame with its light and air (#573). */
export interface Sky {
	draw(realDt: number): void;
	setLevel(level: AirLevel): void;
	dispose(): void;
}

/** Device pixels across a dither cell. */
const CELL_PIXELS = 2.6;
/** Metres from the eye to the heir, where a cell is that size. */
const FOCUS = 16.5;

/** Drawn by the processor, and says so. A name that is hidden or unknown counts as a GPU: the quality steps see to it if it is slow. */
export const drawsInSoftware = (gpu: string): boolean => /swiftshader|llvmpipe|microsoft basic render/i.test(gpu);

function gpuName(renderer: WebGLRenderer): string {
	const gl = renderer.getContext();
	const info = gl.getExtension('WEBGL_debug_renderer_info');
	return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/** three's own light from `applyLighting`: the painted light would double or treble a frame a GPU isn't there to draw. */
function plainSky(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): Sky {
	return { draw: () => renderer.render(scene, camera), setLevel() {}, dispose() {} };
}

export function createSky(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, force = false): Sky {
	if (!force && drawsInSoftware(gpuName(renderer))) return plainSky(renderer, scene, camera);
	installAtmosphere();
	const beyond = new Beyond();
	const motes = new Motes();
	// In the same group, so the painted close-ups hide both.
	beyond.group.add(motes.mesh);
	scene.add(beyond.group);
	const post = canPost(renderer) ? new AtmospherePost(renderer) : null;
	let level: AirLevel = 'full';
	const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
	const onMotion = () => holdAir(motion?.matches ?? false);
	onMotion();
	motion?.addEventListener('change', onMotion);

	/** Post passes run at this level, on this machine. */
	const passes = () => (level === 'plain' ? null : post);

	return {
		draw(realDt) {
			const u = ATMOSPHERE;
			const changed = stepAir(scene, realDt);
			const mood = airMood();
			const room = airRoom();
			if (changed) {
				beyond.setMood(mood);
				post?.setMood(mood);
				if (room) beyond.setRoom(room.halfWidth, room.halfDepth);
			}
			const p = passes();
			u.atmOn.value = 1;
			// The light breaks into bands and dither with the post passes; the lowest rungs keep it smooth.
			u.atmDither.value = p ? 1 : 0;
			u.atmPost.value = p ? 1 : 0;
			u.atmSaturation.value = p ? -1 : mood.saturation;
			// Cell sizes go in halvings, so the pattern never slides from one size to the next.
			const perMetre = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360) * FOCUS);
			u.atmCell.value = 0.05 * 2 ** Math.round(Math.log2(CELL_PIXELS / perMetre / 0.05));
			if (room) motes.update(mood, room.halfWidth * room.halfDepth * 4, level, airStill(), 1 / (perMetre * FOCUS), room.glows.find((g) => g.embers) ?? null);
			// Count the whole frame, not only its last pass: `renderer.info` is what the perf spec reads.
			renderer.info.autoReset = false;
			renderer.info.reset();
			if (p) p.render(scene, camera);
			else {
				renderer.setRenderTarget(null);
				renderer.render(scene, camera);
			}
			renderer.info.autoReset = true;
		},
		setLevel(to) {
			level = to;
			if (post) post.settings.shade = to === 'full';
		},
		dispose() {
			motion?.removeEventListener('change', onMotion);
			beyond.group.removeFromParent();
			beyond.dispose();
			post?.dispose();
		},
	};
}

/** Run `draw` with three's own light and no backdrop: the painted chest close-up keeps the family's colours (D42). */
export function withPlainLight(scene: Scene, draw: () => void): void {
	const beyond = scene.getObjectByName('beyond');
	const on = ATMOSPHERE.atmOn.value;
	ATMOSPHERE.atmOn.value = 0;
	if (beyond) beyond.visible = false;
	draw();
	if (beyond) beyond.visible = true;
	ATMOSPHERE.atmOn.value = on;
}
