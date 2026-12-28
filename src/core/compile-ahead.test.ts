import { Camera, Group, Mesh, type Object3D, Scene, type WebGLRenderer, WebGLRenderTarget } from 'three';
import { describe, expect, it } from 'vitest';
import { CompileAhead } from './compile-ahead';

function rig(settle = 0) {
	const scene = new Scene();
	const calls: { object: Object3D; target: unknown; scene: unknown }[] = [];
	let target: WebGLRenderTarget | null = null;
	const programs: object[] = [];
	/** Meshes whose shader is there already. */
	const known = new Set<Object3D>();
	const renderer = {
		info: { programs },
		getRenderTarget: () => target,
		setRenderTarget: (t: WebGLRenderTarget | null) => void (target = t),
		compile: (object: Object3D, _camera: Camera, into: Scene) => {
			calls.push({ object, target, scene: into });
			if (!known.has(object)) programs.push({});
			return new Set();
		},
	};
	const ahead = new CompileAhead(renderer as unknown as WebGLRenderer, scene, new Camera(), settle);
	const draw = (into: WebGLRenderTarget | null) => scene.onBeforeRender(renderer as never, scene, new Camera() as never, into as never, null as never, null as never);
	return { ahead, known, scene, calls, draw, target: () => target };
}

describe('CompileAhead', () => {
	it('builds one thing a step, for the buffer the scene is drawn into, and leaves the renderer as it was', () => {
		const { ahead, scene, calls, draw, target } = rig();
		const [a, b] = [new Mesh(), new Mesh()];
		const buffer = new WebGLRenderTarget(4, 4);
		ahead.add(new Group().add(a, new Group()), b);
		draw(buffer);
		ahead.step();
		expect(calls).toEqual([{ object: a, target: buffer, scene }]);
		expect(target()).toBeNull();
		expect(ahead.waiting).toBe(1);
		// Drawn straight to the screen from here on.
		draw(null);
		ahead.step();
		ahead.step();
		expect(calls.slice(1)).toEqual([{ object: b, target: null, scene }]);
	});

	it('waits for a first frame, before which the buffer isn\'t known', () => {
		const { ahead, calls, draw } = rig();
		ahead.add(new Mesh());
		ahead.step();
		expect(calls).toEqual([]);
		draw(null);
		ahead.step();
		expect(calls).toHaveLength(1);
	});

	it('goes past what needs no new shader in the same frame', () => {
		const { ahead, known, calls, draw } = rig();
		const [a, b, c] = [new Mesh(), new Mesh(), new Mesh()];
		known.add(a).add(b);
		ahead.add(a, b, c);
		draw(null);
		ahead.step();
		expect(calls.map((call) => call.object)).toEqual([a, b, c]);
	});

	it('builds a piece when its turn comes, and prepares its other ways of being drawn', () => {
		const { ahead, calls, draw } = rig();
		const [parent, child, twin] = [new Mesh(), new Mesh(), new Mesh()];
		parent.add(child);
		let made = 0;
		ahead.also(() => twin);
		ahead.add(() => (made++, parent));
		expect(made).toBe(0);
		draw(null);
		while (ahead.waiting) ahead.step();
		expect(made).toBe(1);
		// The parent goes in without its child, which has a turn of its own.
		expect(calls).toHaveLength(3);
		expect(calls[0]!.object.children).toEqual([]);
		expect(calls.slice(1).map((call) => call.object)).toEqual([child, twin]);
	});

	it('leaves the first frames of the game alone', () => {
		const { ahead, calls, draw } = rig(3);
		ahead.add(new Mesh());
		draw(null);
		for (let i = 0; i < 3; i++) ahead.step();
		expect(calls).toEqual([]);
		ahead.step();
		expect(calls).toHaveLength(1);
	});
});
