import { Camera, Group, Mesh, MeshStandardMaterial, type Object3D, Scene, type WebGLRenderer, WebGLRenderTarget } from 'three';
import { describe, expect, it } from 'vitest';
import { CompileAhead } from './compile-ahead';

/** The pieces go in as copies, so tests know them by name. */
const mesh = (name: string) => Object.assign(new Mesh(), { name });

function rig(settle = 0) {
	const scene = new Scene();
	const calls: { name: string; object: Object3D; target: unknown; scene: unknown }[] = [];
	let target: WebGLRenderTarget | null = null;
	const programs: object[] = [];
	const renderer = {
		info: { programs },
		getRenderTarget: () => target,
		setRenderTarget: (t: WebGLRenderTarget | null) => void (target = t),
		compile: (object: Object3D, _camera: Camera, into: Scene) => {
			calls.push({ name: object.name, object, target, scene: into });
			// One whose name starts with 'known' has its shader already.
			if (!object.name.startsWith('known')) programs.push({});
			return new Set();
		},
	};
	const ahead = new CompileAhead(renderer as unknown as WebGLRenderer, scene, new Camera(), settle);
	const draw = (into: WebGLRenderTarget | null) => scene.onBeforeRender(renderer as never, scene, new Camera() as never, into as never, null as never, null as never);
	/** What the next frame draws besides the scene. */
	const drawn = () => scene.children.flatMap((c) => c.children.map((o) => o.name));
	return { ahead, drawn, scene, calls, draw, target: () => target };
}

describe('CompileAhead', () => {
	it('builds one thing a step, for the buffer the scene is drawn into, and leaves the renderer as it was', () => {
		const { ahead, scene, calls, draw, target } = rig();
		const buffer = new WebGLRenderTarget(4, 4);
		ahead.add(new Group().add(mesh('a'), new Group()), mesh('b'));
		draw(buffer);
		ahead.step();
		expect(calls).toMatchObject([{ name: 'a' }]);
		expect(calls[0]).toMatchObject({ target: buffer, scene });
		expect(target()).toBeNull();
		// Drawn straight to the screen from here on.
		draw(null);
		while (ahead.waiting) ahead.step();
		expect(calls.map((c) => c.name)).toEqual(['a', 'b']);
		expect(calls[1]!.target).toBeNull();
	});

	it('waits for a first frame, before which the buffer isn\'t known', () => {
		const { ahead, calls, draw } = rig();
		ahead.add(mesh('a'));
		ahead.step();
		expect(calls).toEqual([]);
		draw(null);
		ahead.step();
		expect(calls).toHaveLength(1);
	});

	it('goes past what needs no new shader in the same frame', () => {
		const { ahead, calls, draw } = rig();
		ahead.add(mesh('known 1'), mesh('known 2'), mesh('new'), mesh('later'));
		draw(null);
		ahead.step();
		expect(calls.map((c) => c.name)).toEqual(['known 1', 'known 2', 'new']);
	});

	it('builds a piece when its turn comes, and prepares its other ways of being drawn', () => {
		const { ahead, calls, draw } = rig();
		let made = 0;
		ahead.also(() => mesh('twin'));
		ahead.add(() => (made++, mesh('parent').add(mesh('child'))));
		expect(made).toBe(0);
		draw(null);
		while (ahead.waiting) ahead.step();
		expect(made).toBe(1);
		// The parent goes in without its child, which has a turn of its own.
		expect(calls.map((c) => c.name)).toEqual(['parent', 'child', 'twin']);
		expect(calls[0]!.object.children).toEqual([]);
	});

	it('leaves the first frames of the game alone', () => {
		const { ahead, calls, draw } = rig(3);
		ahead.add(mesh('a'));
		draw(null);
		for (let i = 0; i < 3; i++) ahead.step();
		expect(calls).toEqual([]);
		ahead.step();
		expect(calls).toHaveLength(1);
	});

	it('draws each new shader for one frame, but a large one only when nobody sees it', () => {
		const { ahead, scene, drawn, draw } = rig();
		const large = mesh('large');
		large.material = new MeshStandardMaterial() as never;
		ahead.add(large, mesh('small'), mesh('known'));
		draw(null);
		const seen: string[] = [];
		while (ahead.waiting) {
			ahead.sweep();
			ahead.step();
			seen.push(...drawn());
		}
		expect(seen).toEqual(['small']);
		expect(ahead.largeReady).toBe(true);
		ahead.sweep();
		expect(scene.children).toEqual([]);
		ahead.drawUnseen();
		expect(drawn()).toEqual(['large']);
		expect(ahead.largeReady).toBe(false);
	});

	it('waits for code on its way, and builds everything at once when asked', async () => {
		const { ahead, calls, draw } = rig(9);
		const code = Promise.resolve().then(() => ahead.add(mesh('fetched')));
		ahead.expect(code);
		ahead.expect(Promise.reject(new Error('offline')));
		expect(ahead.waiting).toBe(2);
		await code.then(() => {});
		expect(ahead.waiting).toBe(1);
		draw(null);
		ahead.add(mesh('a'), () => mesh('b'));
		ahead.finish();
		expect(calls.map((c) => c.name)).toEqual(['fetched', 'a', 'b']);
		expect(ahead.waiting).toBe(0);
	});
});
