import { createLights } from '@art/lighting';
import { createSky, type Sky } from '@art/look/sky';
import type { AirLevel } from './quality';
import { NeutralToneMapping, PerspectiveCamera, Scene, WebGLRenderer } from 'three';

export interface RenderSetup {
	scene: Scene;
	camera: PerspectiveCamera;
	renderer: WebGLRenderer | null;
	resize(): void;
	/** Draw at `pixelRatio`, with or without the sun's shadows, with this much atmosphere: the quality step (#460, #573). What it adds or takes away fades, unless `atOnce`. */
	setQuality(pixelRatio: number, shadows: boolean, air: AirLevel, atOnce?: boolean): void;
	/** Draw the game's frame, with its light and air. Does nothing without a renderer. */
	draw(realDt: number): void;
}

/** Highest device pixel ratio drawn at full quality. quality.ts steps down from here. */
export const MAX_PIXEL_RATIO = 2;

/**
 * Scene, camera, base lighting and the WebGL renderer. Lights come from
 * src/art (the warm storybook village preset); world/ may switch area with
 * `applyLighting()` or add room lights, but shouldn't remove these.
 */
export function createRenderSetup(container: HTMLElement, enabled: boolean, forceAir = false): RenderSetup {
	const scene = new Scene();

	const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
	camera.position.set(0, 14, 12);
	camera.lookAt(0, 0, 0);

	createLights(scene);

	let renderer: WebGLRenderer | null = null;
	let sky: Sky | null = null;
	if (enabled) {
		try {
			renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
			renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
			renderer.shadowMap.enabled = true;
			// Neutral keeps the palette's saturation where ACES would wash the greens out.
			renderer.toneMapping = NeutralToneMapping;
			container.appendChild(renderer.domElement);
			sky = createSky(renderer, scene, camera, forceAir);
		} catch (err) {
			console.warn('WebGL unavailable, running without a renderer', err);
			renderer = null;
		}
	}

	const resize = () => {
		const w = container.clientWidth || window.innerWidth;
		const h = container.clientHeight || window.innerHeight;
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		renderer?.setSize(w, h, false);
	};
	resize();
	window.addEventListener('resize', resize);

	const setQuality = (pixelRatio: number, shadows: boolean, air: AirLevel, atOnce = false) => {
		if (!renderer) return;
		sky?.setLevel(air, shadows, atOnce);
		// Keeps the drawing-buffer size in step with the CSS size.
		renderer.setPixelRatio(pixelRatio);
	};

	return { scene, camera, renderer, resize, setQuality, draw: (realDt) => sky?.draw(realDt) };
}
