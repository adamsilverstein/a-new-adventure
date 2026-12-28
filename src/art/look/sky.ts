import type { AirLevel } from '@core/quality';
import { Color, DirectionalLight, LinearSRGBColorSpace, NoToneMapping, type PerspectiveCamera, type Scene, Vector2, type WebGLRenderer } from 'three';
import { LIGHT_NAMES, LIGHTING, type LightingArea, withPresetLight } from '../lighting';
import { airMood, airRains, airRoom, airStill, holdAir, stepAir } from './air';
import { ATMOSPHERE, installAtmosphere } from './atmosphere';
import { Beyond } from './beyond';
import { Fades } from './fades';
import { Footprints } from './footprints';
import { type Mood, moodFor } from './moods';
import { Rain } from './rain';
import { AtmospherePost, canPost } from './post';

/** Draws the game's frame with its light and air (#573). */
export interface Sky {
	draw(realDt: number): void;
	/** Take on a quality step's air and shadows: over about a second, or `atOnce`. */
	setLevel(level: AirLevel, shadows: boolean, atOnce: boolean): void;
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
	const shadows = new Shadows(scene);
	return {
		draw(realDt) {
			shadows.step(realDt);
			renderer.render(scene, camera);
		},
		setLevel: (level, on, atOnce) => shadows.set(level, on, atOnce),
		dispose: () => shadows.dispose(),
	};
}

/** The fades of a quality step, and the two of them every sky has: the sun's shadows, and the round ones that stand in for them. */
class Shadows extends Fades {
	private readonly footprints: Footprints;

	constructor(private readonly scene: Scene) {
		super();
		this.footprints = new Footprints(scene);
	}

	override set(air: AirLevel, shadows: boolean, atOnce: boolean): void {
		super.set(air, shadows, atOnce);
		this.cast();
	}

	override step(dt: number): void {
		super.step(dt);
		this.cast();
		this.footprints.update(1 - this.shown.shadow, dt);
	}

	/** By value, never by turning the shadow map or the sun's `castShadow` off: three would rebuild every material's shader at once, a long stop on just the machines that are already slow. */
	private cast(): void {
		const sun = this.scene.getObjectByName(LIGHT_NAMES.sun);
		if (!(sun instanceof DirectionalLight)) return;
		const { shadow } = this.shown;
		sun.shadow.intensity = shadow;
		sun.shadow.autoUpdate = shadow > 0;
		// The shaders look the map up at any strength, so there has to be one, even where the game opens on this step.
		if (shadow === 0 && !sun.shadow.map) sun.shadow.needsUpdate = true;
	}

	dispose(): void {
		this.footprints.dispose();
	}
}

/** Light on open ground: half way from shade to sun in the painted light, and all of three's own. */
const painted = (m: Mood): Color => m.ramp[2]!.clone().lerp(m.ramp[3]!, 0.35);
function plain(area: LightingArea): Color {
	const { sun, sky } = LIGHTING[area];
	return new Color(sun.color).multiplyScalar(sun.intensity * Math.sin(sun.elevation)).add(new Color(sky.color).multiplyScalar(sky.intensity));
}
const over = (a: Color, b: Color): Color => new Color(a.r / b.r, a.g / b.g, a.b / b.b);
const HOME = over(painted(moodFor('village', 0)), plain('village'));

/** Light through leaves, which three's warm forest sun has none of: without it the brown earth turns red. */
const LEAVES = new Color(1.05, 1.25, 1);

const bright = (c: Color): number => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
/** The least of three's light a room keeps, on average: the night rooms have lost their lamps too. */
const DIMMEST = 0.52;

/** What the last quality step lays over three's light so a room keeps its own tone: cold at the river, dim and green in the deep forest, nothing in the village (#668). */
export function toneOf(mood: Mood, area: LightingArea): Color {
	const t = over(over(painted(mood), plain(area)), HOME);
	// Not all the way: with no shafts or pools of light, a dark room would only be dark.
	t.setRGB(t.r ** 0.8, t.g ** 0.8, t.b ** 0.8);
	if (area === 'forest') t.multiply(LEAVES);
	t.multiplyScalar(mood.plain);
	return t.multiplyScalar(Math.max(1, DIMMEST / bright(t)));
}

const encoded = new Color();
const size = new Vector2();
/** CSS pixels an enemy's outline gains on the last quality step, where there is no mist or edge light behind it (#691). */
const WIDER_INK = 1.25;

/**
 * The last quality step: three's own light straight to the canvas, for what a frame cost before the painted light.
 * It uses the shaders made for the post passes' target (see `createSky`), so stepping to it in a fight builds none:
 * `atmScreen` has them tone map and encode for themselves.
 */
function drawPlain(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
	const { background } = scene;
	// Cleared to, not drawn, so no shader encodes it.
	if (background instanceof Color) scene.background = encoded.copy(background).convertLinearToSRGB();
	ATMOSPHERE.atmScreen.value = 1;
	renderer.setRenderTarget(null);
	withPresetLight(scene, () => withPlainLight(scene, () => renderer.render(scene, camera)));
	ATMOSPHERE.atmScreen.value = 0;
	scene.background = background;
}

export function createSky(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, force = false): Sky {
	if (!force && drawsInSoftware(gpuName(renderer))) return plainSky(renderer, scene, camera);
	installAtmosphere();
	const beyond = new Beyond();
	scene.add(beyond.group);
	const rain = new Rain();
	scene.add(rain.group);
	const post = canPost(renderer) ? new AtmospherePost(renderer) : null;
	if (post) {
		// A shader is made for where it draws to and what the renderer does there. With nothing left to do on the canvas,
		// it takes the same shaders as the post passes' target. The last pass, and `drawPlain`, tone map and encode.
		renderer.toneMapping = NoToneMapping;
		renderer.outputColorSpace = LinearSRGBColorSpace;
	}
	const fades = new Shadows(scene);
	const beam = new Color();
	const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
	const onMotion = () => holdAir(motion?.matches ?? false);
	onMotion();
	motion?.addEventListener('change', onMotion);

	return {
		draw(realDt) {
			const u = ATMOSPHERE;
			fades.step(realDt);
			const { level, shown } = fades;
			const changed = stepAir(scene, realDt);
			const mood = airMood();
			const room = airRoom();
			if (changed) {
				beyond.setMood(mood);
				post?.setMood(mood);
				u.atmTint.value.copy(toneOf(mood, (scene.userData.lighting as LightingArea | undefined) ?? 'village'));
				u.atmWash.value.copy(mood.mistHigh).multiplyScalar(mood.mistFlat);
				u.atmLift.value = 1 + 0.6 * Math.max(0, 1 - bright(u.atmTint.value));
				// Deeper in colour than the pass's own, which lies over ground its contact shade has darkened: over lighter ground it would look grey.
				beam.copy(mood.shaft).multiply(mood.shaft).lerp(mood.shaft, 0.5);
				u.atmTone.value = Math.min(1, mood.saturation / moodFor('village', 0).saturation);
				if (room) beyond.setRoom(room.halfWidth, room.halfDepth);
			}
			// At every level but the last, which has its own way round this: drawing straight to the screen would need every material's shader built again.
			const p = level === 'off' ? null : post;
			// Falling rain goes where the glow goes: not on the last two quality steps, whose rainy rooms are only grey and wet.
			rain.draw(camera, airStill() ? 0 : realDt, airRains() && !airStill() ? shown.bloom : 0);
			u.atmOn.value = 1;
			// The light breaks into bands and dither with the post passes; the lowest rungs keep it smooth.
			u.atmDither.value = p && level !== 'plain' ? 1 : 0;
			u.atmPost.value = p ? 1 : 0;
			// Clip space is two across, and the renderer's size is in CSS pixels.
			if (level === 'off') u.atmInkWide.value.set(2, 2).multiplyScalar(WIDER_INK).divide(renderer.getSize(size));
			else u.atmInkWide.value.set(0, 0);
			u.atmHaze.value = shown.haze;
			// What the shafts' own pass doesn't show, the materials do.
			const shade = p ? shown.shade : 0;
			u.atmBeams.value.copy(beam).multiplyScalar(mood.shaftStrength * (1 - shade) * shown.haze);
			if (p) Object.assign(p.settings, { shade, bloom: shown.bloom });
			u.atmSaturation.value = p ? -1 : mood.saturation;
			// Cell sizes go in halvings, so the pattern never slides from one size to the next.
			const perMetre = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360) * FOCUS);
			u.atmCell.value = 0.05 * 2 ** Math.round(Math.log2(CELL_PIXELS / perMetre / 0.05));
			// Count the whole frame, not only its last pass: `renderer.info` is what the perf spec reads.
			renderer.info.autoReset = false;
			renderer.info.reset();
			if (p) p.render(scene, camera);
			else if (post) drawPlain(renderer, scene, camera);
			else if (level === 'off') withPresetLight(scene, () => withPlainLight(scene, () => renderer.render(scene, camera)));
			else {
				renderer.setRenderTarget(null);
				renderer.render(scene, camera);
			}
			renderer.info.autoReset = true;
		},
		setLevel: (level, shadows, atOnce) => fades.set(level, shadows, atOnce),
		dispose() {
			fades.dispose();
			motion?.removeEventListener('change', onMotion);
			beyond.group.removeFromParent();
			beyond.dispose();
			rain.dispose();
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
