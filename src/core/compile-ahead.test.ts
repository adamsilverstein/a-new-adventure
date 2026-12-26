import { Camera, Group, Mesh, type Object3D, Scene, type WebGLRenderer, WebGLRenderTarget } from 'three';
import { describe, expect, it } from 'vitest';
import { CompileAhead } from './compile-ahead';

function rig() {
	const scene = new Scene();
	const calls: { object: Object3D; target: unknown; scene: unknown }[] = [];
	let target: WebGLRenderTarget | null = null;
	const renderer = {
		getRenderTarget: () => target,
		setRenderTarget: (t: WebGLRenderTarget | null) => void (target = t),
		compile: (object: Object3D, _camera: Camera, into: Scene) => (calls.push({ object, target, scene: into }), new Set()),
	};
	const ahead = new CompileAhead(renderer as unknown as WebGLRenderer, scene, new Camera());
	const draw = (into: WebGLRenderTarget | null) => scene.onBeforeRender(renderer as never, scene, new Camera() as never, into as never, null as never, null as never);
	return { ahead, scene, calls, draw, target: () => target };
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
});
