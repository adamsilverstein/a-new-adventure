import { createLights } from '@art/lighting';
import { NeutralToneMapping, PerspectiveCamera, Scene, WebGLRenderer } from 'three';

export interface RenderSetup {
	scene: Scene;
	camera: PerspectiveCamera;
	renderer: WebGLRenderer | null;
	resize(): void;
}

/**
 * Scene, camera, base lighting and the WebGL renderer. Lights come from
 * src/art (the warm storybook village preset); world/ may switch area with
 * `applyLighting()` or add room lights, but shouldn't remove these.
 */
export function createRenderSetup(container: HTMLElement, enabled: boolean): RenderSetup {
	const scene = new Scene();

	const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
	camera.position.set(0, 14, 12);
	camera.lookAt(0, 0, 0);

	createLights(scene);

	let renderer: WebGLRenderer | null = null;
	if (enabled) {
		try {
			renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
			renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
			renderer.shadowMap.enabled = true;
			// Neutral keeps the palette's saturation where ACES would wash the greens out.
			renderer.toneMapping = NeutralToneMapping;
			container.appendChild(renderer.domElement);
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

	return { scene, camera, renderer, resize };
}
