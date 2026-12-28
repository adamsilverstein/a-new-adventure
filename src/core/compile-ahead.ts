import type { Camera, Object3D, Scene, WebGLRenderer, WebGLRenderTarget } from 'three';

type Renderer = Pick<WebGLRenderer, 'compile' | 'info' | 'getRenderTarget' | 'setRenderTarget'>;

/** A piece to prepare, or what builds it when its turn comes. */
export type Piece = Object3D | (() => Object3D | Object3D[]);

/** Frames may take this long over pieces whose shaders are there already, ms. */
const STEP_MS = 3;
/** Frames to leave the game to itself at the start: they run long enough with the first room's own shaders. */
const SETTLE = 60;

/**
 * Builds the shaders of things not yet seen, one a frame, so the first frame to show one doesn't stop for it.
 * Queue real pieces with their real materials: a shader is only reused by a mesh that needs exactly the same one,
 * down to the fog, the lights and the buffer it is drawn into, so those come from the scene as it was last drawn.
 *
 * Browsers with KHR_parallel_shader_compile link on another thread while play goes on. The others link when the
 * shader is asked for, or sooner if they can.
 */
export class CompileAhead {
	private readonly queue: Piece[] = [];
	/** Everything prepared, never disposed: a shader goes with the last material that uses it, and then the next room to need it waits again. */
	private readonly kept: Object3D[] = [];
	private readonly twins: ((piece: Object3D) => Object3D)[] = [];
	/** Where the scene was last drawn, or undefined before the first frame. */
	private target: WebGLRenderTarget | null | undefined;

	constructor(
		private readonly renderer: Renderer,
		private readonly scene: Scene,
		private readonly camera: Camera,
		private settle = SETTLE,
	) {
		scene.onBeforeRender = (_renderer, _scene, _camera, target) => void (this.target = target as unknown as WebGLRenderTarget | null);
	}

	get waiting(): number {
		return this.queue.length;
	}

	/** Queue every mesh in `pieces`. They are kept for good, so don't dispose of their materials. */
	add(...pieces: Piece[]): void {
		for (const piece of pieces) {
			if (typeof piece === 'function') this.queue.push(piece);
			else this.spread(piece);
		}
	}

	/** `twin` gives the other ways a piece can be drawn, such as camera/'s see-through copies. They are prepared along with it. */
	also(twin: (piece: Object3D) => Object3D): void {
		this.twins.push(twin);
	}

	/** Build one shader, or one piece. Call it on a frame with time to spare. */
	step(): void {
		if (this.target === undefined || this.settle-- > 0) return;
		const until = performance.now() + STEP_MS;
		const programs = this.renderer.info.programs;
		const had = programs?.length;
		while (this.queue.length) {
			const next = this.queue.shift()!;
			if (typeof next === 'function') {
				for (const piece of [next()].flat()) this.spread(piece);
				return;
			}
			const was = this.renderer.getRenderTarget();
			this.renderer.setRenderTarget(this.target);
			this.renderer.compile(next, this.camera, this.scene);
			this.renderer.setRenderTarget(was);
			if (programs?.length !== had || performance.now() > until) return;
		}
	}

	/** Queue the meshes of `piece` and its twins one by one, bare: `compile` goes through children too. */
	private spread(piece: Object3D): void {
		this.kept.push(piece);
		for (const root of [piece, ...this.twins.map((twin) => twin(piece))]) {
			root.traverse((o) => {
				if (!('material' in o)) return;
				const bare = o.children.length ? o.clone(false) : o;
				this.kept.push(bare);
				this.queue.push(bare);
			});
		}
	}
}
