import type { Camera, Object3D, Scene, WebGLRenderer, WebGLRenderTarget } from 'three';

type Renderer = Pick<WebGLRenderer, 'compile' | 'getRenderTarget' | 'setRenderTarget'>;

/**
 * Builds the shaders of things not yet seen, one at a time, so the first frame to show one doesn't stop for it.
 * Queue real pieces with their real materials: a shader is only reused by a mesh that needs exactly the same one,
 * down to the fog, the lights and the buffer it is drawn into, so those come from the scene as it was last drawn.
 *
 * Browsers with KHR_parallel_shader_compile link on another thread while play goes on. The others link when the
 * shader is asked for, or sooner if they can.
 */
export class CompileAhead {
	private readonly queue: Object3D[] = [];
	/** Where the scene was last drawn, or undefined before the first frame. */
	private target: WebGLRenderTarget | null | undefined;

	constructor(
		private readonly renderer: Renderer,
		private readonly scene: Scene,
		private readonly camera: Camera,
	) {
		scene.onBeforeRender = (_renderer, _scene, _camera, target) => void (this.target = target as unknown as WebGLRenderTarget | null);
	}

	get waiting(): number {
		return this.queue.length;
	}

	/** Queue every mesh in `objects`. Don't dispose of their materials after: a shader goes with the last material that uses it. */
	add(...objects: Object3D[]): void {
		for (const object of objects) object.traverse((o) => void ('material' in o && this.queue.push(o)));
	}

	/** Start one mesh's shader. Call it on a frame with time to spare. */
	step(): void {
		if (this.target === undefined) return;
		const next = this.queue.shift();
		if (!next) return;
		const was = this.renderer.getRenderTarget();
		this.renderer.setRenderTarget(this.target);
		this.renderer.compile(next, this.camera, this.scene);
		this.renderer.setRenderTarget(was);
	}
}
