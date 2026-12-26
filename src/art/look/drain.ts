import { Color, FramebufferTexture, Mesh, MeshBasicMaterial, NoBlending, type Object3D, OrthographicCamera, type PerspectiveCamera, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type WebGLRenderer, WebGLRenderTarget } from 'three';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
	vUv = uv;
	gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tPicture;
/** The heir's own colours, unlit, and nothing else. */
uniform sampler2D tHeir;
uniform vec2 at;
uniform float aspect;
/** Everything further than this from the heir has lost its colour, give or take the dithered edge. */
uniform float front;
uniform float edge;
uniform float cell;
/** With less motion asked for, how much colour has gone everywhere at once; below 0, it goes from the edges in. */
uniform float even;
/** The shadow round the fallen heir: how far it spreads, and how far from them it is looked for, in screen heights. */
const float SHADE = 0.09;
const float SHADE_FROM = 0.7;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
	vec3 c = texture2D(tPicture, vUv).rgb;
	vec2 p = floor(gl_FragCoord.xy / cell);
	float d = length((vUv - at) * vec2(aspect, 1.0));
	float drained = even >= 0.0 ? even : step(front + bayer4(p) * edge, d);
	float light = dot(c, vec3(0.3, 0.59, 0.11));
	vec4 heir = texture2D(tHeir, vUv);
	// The world goes dim as well as grey, its bright doorways too, and the heir stays light on it.
	vec3 ink = mix(vec3(0.035, 0.035, 0.07), vec3(0.8, 0.8, 0.84), min(light * mix(0.5, 1.2, heir.a), 1.0));
	// The cape and sash, told by the colour they were made in: a red roof or a warning ring goes grey with the rest.
	// By how little green and blue is in it, as auburn hair is nearly as red.
	float red = heir.a * step(0.15, heir.r) * (1.0 - smoothstep(0.085, 0.12, max(heir.g, heir.b) / max(heir.r, 0.01)));
	// Nothing else ties a grey body to grey ground: a soft shadow round it, over foes too, a little below it.
	float near = 0.0;
	if (drained > 0.0 && d < SHADE_FROM) {
		for (int i = 0; i < 16; i++) {
			float r = sqrt((float(i) + 0.5) / 16.0);
			float turn = float(i) * 2.39996 + bayer4(p) * 6.283;
			near += texture2D(tHeir, vUv + SHADE * r * vec2(cos(turn) / aspect, sin(turn)) + vec2(0.0, 0.02)).a * (1.0 - 0.6 * r);
		}
	}
	ink *= 1.0 - 0.7 * smoothstep(0.0, 5.0, near) * (1.0 - heir.a);
	vec3 kept = vec3(1.0, 0.16, 0.15) * min(c.r * 1.15, 1.0);
	gl_FragColor = vec4(mix(c, mix(ink, kept, red), drained), 1.0);
}
`;

/** Width of the dithered edge, in screen heights, and the side of its cells in CSS pixels. */
const EDGE = 0.45;
const CELL = 3;

/**
 * Colour draining from the picture towards the heir, all but the red they wear (#637). It paints over whatever has
 * been drawn to the canvas, so it works the same with or without the atmosphere's own passes.
 */
export class Drain {
	private readonly quad = new Mesh(new PlaneGeometry(2, 2));
	private readonly ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
	private readonly heir = new WebGLRenderTarget(1, 1);
	private readonly flat = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
	private readonly size = new Vector2();
	private readonly at = new Vector3();
	private readonly clear = new Color();
	private picture = new FramebufferTexture(1, 1);
	private readonly paint = new ShaderMaterial({
		vertexShader: VERTEX,
		fragmentShader: FRAGMENT,
		uniforms: { tPicture: { value: this.picture }, tHeir: { value: this.heir.texture }, at: { value: new Vector2() }, aspect: { value: 1 }, front: { value: 9 }, edge: { value: EDGE }, cell: { value: CELL }, even: { value: -1 } },
		depthTest: false,
		depthWrite: false,
		toneMapped: false,
		blending: NoBlending,
	});

	constructor(private readonly renderer: WebGLRenderer) {
		this.quad.frustumCulled = false;
		this.quad.material = this.paint;
	}

	/**
	 * @param amount 0 for the picture as it is, 1 for no colour left but the heir's red.
	 * @param calm Fade it everywhere at once, with no edge crossing the screen.
	 */
	render(camera: PerspectiveCamera, heir: Object3D, amount: number, calm = false): void {
		const { renderer, size, paint } = this;
		renderer.getDrawingBufferSize(size);
		if (this.picture.image.width !== size.x || this.picture.image.height !== size.y) {
			this.picture.dispose();
			this.picture = new FramebufferTexture(size.x, size.y);
			paint.uniforms.tPicture!.value = this.picture;
			this.heir.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
		}
		renderer.copyFramebufferToTexture(this.picture);
		this.outline(camera, heir);

		heir.getWorldPosition(this.at);
		this.at.y += 0.6;
		this.at.project(camera);
		const x = this.at.x / 2 + 0.5;
		const y = this.at.y / 2 + 0.5;
		const aspect = size.x / size.y;
		const far = Math.hypot(Math.max(x, 1 - x) * aspect, Math.max(y, 1 - y));
		(paint.uniforms.at!.value as Vector2).set(x, y);
		paint.uniforms.aspect!.value = aspect;
		paint.uniforms.front!.value = far - amount * (far + EDGE);
		paint.uniforms.even!.value = calm ? amount : -1;
		paint.uniforms.cell!.value = Math.max(1, Math.round(CELL * renderer.getPixelRatio()));
		const { autoClear } = renderer;
		renderer.autoClear = false;
		renderer.render(this.quad, this.ortho);
		renderer.autoClear = autoClear;
	}

	/** The heir's shape alone, whatever stands in front: the picture says which of it shows. */
	private outline(camera: PerspectiveCamera, heir: Object3D): void {
		const { renderer } = this;
		const body = heir.getObjectByProperty('type', 'SkinnedMesh') as Mesh | undefined;
		renderer.getClearColor(this.clear);
		const alpha = renderer.getClearAlpha();
		renderer.setRenderTarget(this.heir);
		renderer.setClearColor(0, 0);
		renderer.clear();
		if (body) {
			// Its own second drawing and its shield hang from it; the shape needs neither.
			const { material, children } = body;
			body.children = [];
			body.material = this.flat;
			renderer.render(body, camera);
			body.material = material;
			body.children = children;
		}
		renderer.setClearColor(this.clear, alpha);
		renderer.setRenderTarget(null);
	}

	dispose(): void {
		this.picture.dispose();
		this.heir.dispose();
		this.flat.dispose();
		this.paint.dispose();
		this.quad.geometry.dispose();
	}
}
