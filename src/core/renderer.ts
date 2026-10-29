import { AmbientLight, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three';

export interface RenderSetup {
	scene: Scene;
	camera: PerspectiveCamera;
	renderer: WebGLRenderer | null;
	resize(): void;
}

/**
 * Scene, camera, base lighting and the WebGL renderer. Lighting here is a
 * greybox default; world/ may add room lights, but shouldn't remove these.
 */
export function createRenderSetup(container: HTMLElement, enabled: boolean): RenderSetup {
	const scene = new Scene();
	scene.background = new Color(0x2a2633);

	const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
	camera.position.set(0, 14, 12);
	camera.lookAt(0, 0, 0);

	scene.add(new HemisphereLight(0xfff4e0, 0x403850, 0.9));
	scene.add(new AmbientLight(0xffffff, 0.15));
	const sun = new DirectionalLight(0xffffff, 1.6);
	sun.name = 'sun';
	sun.position.set(6, 14, 8);
	sun.castShadow = true;
	sun.shadow.mapSize.set(1024, 1024);
	Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 });
	scene.add(sun);

	let renderer: WebGLRenderer | null = null;
	if (enabled) {
		try {
			renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
			renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
			renderer.shadowMap.enabled = true;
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
