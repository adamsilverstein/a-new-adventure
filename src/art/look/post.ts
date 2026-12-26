import {
	Color,
	DepthTexture,
	HalfFloatType,
	LinearFilter,
	Matrix4,
	Mesh,
	NearestFilter,
	NoBlending,
	NoToneMapping,
	OrthographicCamera,
	type PerspectiveCamera,
	PlaneGeometry,
	type Scene,
	ShaderMaterial,
	UnsignedByteType,
	UnsignedIntType,
	Vector2,
	Vector3,
	type WebGLRenderer,
	WebGLRenderTarget,
} from 'three';
import { ATMOSPHERE, ATMOSPHERE_GLSL } from './atmosphere';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
	vUv = uv;
	gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const SPACE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tDepth;
uniform mat4 invProj;
uniform mat4 camWorld;
vec3 viewAt(vec2 uv) {
	// Read at a depth texel's centre, or a half-size pass reads off its corner and rules lines across the floor.
	vec2 full = vec2(textureSize(tDepth, 0));
	uv = (floor(uv * full) + 0.5) / full;
	vec4 p = invProj * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0);
	return p.xyz / p.w;
}
`;

/** Half-size pass: contact shade in r, sun shafts in g, view depth in b for the blur. */
const OCCLUDE = /* glsl */ `
precision highp float;
${SPACE}
${ATMOSPHERE_GLSL}
uniform vec2 px;
uniform float aspectScale;
void main() {
	vec3 v = viewAt(vUv);
	vec3 r = viewAt(vUv + vec2(px.x, 0.0)), l = viewAt(vUv - vec2(px.x, 0.0));
	vec3 u = viewAt(vUv + vec2(0.0, px.y)), d = viewAt(vUv - vec2(0.0, px.y));
	vec3 dx = abs(r.z - v.z) < abs(v.z - l.z) ? r - v : v - l;
	vec3 dy = abs(u.z - v.z) < abs(v.z - d.z) ? u - v : v - d;
	vec3 n = normalize(cross(dx, dy));
	// A 4x4 set of turns, taken out again by the 4x4 blur.
	float turn = atmBayer(floor(gl_FragCoord.xy));
	float radius = 0.75;
	float reach = radius * aspectScale / -v.z;
	float shade = 0.0;
	for (int i = 0; i < 10; i++) {
		float k = (float(i) + 0.5) / 10.0;
		float a = (k * 3.0 + turn) * 6.28318;
		vec2 o = vec2(cos(a), sin(a)) * reach * (0.12 + 0.88 * k);
		vec3 s = viewAt(vUv + o * vec2(px.x / px.y, 1.0)) - v;
		float len2 = dot(s, s);
		shade += max(dot(s, n) - 0.03, 0.0) / (len2 + 0.02) * smoothstep(radius * radius * 1.6, radius * radius * 0.3, len2);
	}
	shade = clamp(1.0 - shade * 0.17, 0.0, 1.0);

	// Sun through gaps in the canopy, summed along the view ray over the lowest metres.
	vec3 w = (camWorld * vec4(v, 1.0)).xyz;
	vec3 toEye = normalize(cameraPosition - w);
	float top = 6.0;
	float span = clamp((top - w.y) / max(toEye.y, 0.2), 0.0, 9.0);
	float beam = 0.0;
	for (int i = 0; i < 8; i++) {
		float t = (float(i) + turn) / 8.0;
		vec3 p = w + toEye * span * t;
		float gate = atmGoboAt(p);
		// Only the clear gaps make a beam, and it fades towards the crowns.
		beam += smoothstep(0.55, 1.0, gate) * (1.0 - t * 0.6);
	}
	beam = beam / 8.0 * span / 9.0;
	gl_FragColor = vec4(shade, beam, clamp(-v.z / 60.0, 0.0, 1.0), 1.0);
}
`;

const SMOOTH = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 px;
void main() {
	vec4 mid = texture2D(tSrc, vUv);
	vec3 sum = vec3(0.0);
	for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
		vec4 s = texture2D(tSrc, vUv + (vec2(float(x), float(y)) - 1.5) * px);
		float k = max(0.02, 1.0 - abs(s.b - mid.b) * 60.0 * 1.4);
		sum += vec3(s.rg * k, k);
	}
	gl_FragColor = vec4(sum.rg / sum.b, mid.b, 1.0);
}
`;

const BRIGHT = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 px;
void main() {
	vec3 c = vec3(0.0);
	for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) c += min(texture2D(tSrc, vUv + (vec2(float(x), float(y)) * 2.0 - 1.0) * px).rgb, vec3(12.0));
	c *= 0.25;
	float peak = max(c.r, max(c.g, c.b));
	gl_FragColor = vec4(c * smoothstep(1.35, 2.4, peak), 1.0);
}
`;

const BLUR = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 along;
void main() {
	vec3 c = texture2D(tSrc, vUv).rgb * 0.227;
	c += (texture2D(tSrc, vUv + along * 1.385).rgb + texture2D(tSrc, vUv - along * 1.385).rgb) * 0.316;
	c += (texture2D(tSrc, vUv + along * 3.231).rgb + texture2D(tSrc, vUv - along * 3.231).rgb) * 0.0703;
	gl_FragColor = vec4(c, 1.0);
}
`;

const FINISH = /* glsl */ `
precision highp float;
${SPACE}
${ATMOSPHERE_GLSL}
uniform sampler2D tColor;
uniform sampler2D tShade;
uniform sampler2D tBloomA;
uniform sampler2D tBloomB;
uniform sampler2D tBloomC;
uniform vec2 px;
uniform vec3 shaftColor;
uniform vec3 shadeColor;
uniform float useShade;
uniform float bloom;
uniform vec3 grade;
uniform vec2 grid;

vec3 neutral(vec3 color) {
	const float startCompression = 0.8 - 0.04;
	const float desaturation = 0.15;
	float x = min(color.r, min(color.g, color.b));
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max(color.r, max(color.g, color.b));
	if (peak < startCompression) return color;
	float d = 1.0 - startCompression;
	float newPeak = 1.0 - d * d / (peak + d - startCompression);
	color *= newPeak / peak;
	float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
	return mix(color, vec3(newPeak), g);
}
vec3 toSrgb(vec3 c) {
	return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
	vec3 c = texture2D(tColor, vUv).rgb;
	vec2 uv = vUv;
	if (useShade > 0.5) {
		vec3 v = viewAt(uv);
		vec3 w = (camWorld * vec4(v, 1.0)).xyz;
		vec3 n = normalize(cross(dFdx(w), dFdy(w)));
		vec2 p = atmPlane(w, n);
		vec2 fw = fwidth(p);
		vec4 s = texture2D(tShade, uv);
		float shade = atmBand(s.r, 5.0, p + 0.5, fw);
		c *= mix(shadeColor, vec3(1.0), shade);
		float beam = atmBand(smoothstep(0.12, 0.7, s.g), 6.0, p, fw);
		c += shaftColor * beam;
	}
	vec3 halo = texture2D(tBloomA, uv).rgb * 0.5 + texture2D(tBloomB, uv).rgb * 0.7 + texture2D(tBloomC, uv).rgb * 0.8;
	c += halo * bloom;
	// Muted colour, but reds and golds keep theirs: warnings, coins and the family's cape.
	float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
	float warm = smoothstep(0.25, 0.6, (c.r - max(c.g * 0.8, c.b)) / max(c.r, 1e-3));
	c = max(mix(vec3(l), c, mix(grade.x, 1.05, warm)), 0.0);
	vec2 e = vUv - 0.5;
	c *= 1.0 - grade.z * smoothstep(0.22, 0.75, dot(e, e) * 1.6);
	c = toSrgb(clamp(neutral(c), 0.0, 1.0));
	c = clamp((c - 0.4) * grade.y + 0.4, 0.0, 1.0);
	// Break up 8-bit steps in the smooth looks.
	c += (atmBayer(floor(gl_FragCoord.xy)) - 0.5) / 255.0;
	gl_FragColor = vec4(c, 1.0);
}
`;

/** Lays the pixel-grid world into the full-size target, colour and depth. */
const LAY = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tDepth;
void main() {
	gl_FragColor = texture2D(tColor, vUv);
	gl_FragDepth = texture2D(tDepth, vUv).x;
}
`;

export interface PostSettings {
	shade: boolean;
	bloom: boolean;
	/** Width of the world's pixel grid, or 0 for full resolution. */
	grid: number;
}

const FIGURES = 1;

/** The atmosphere's screen passes: contact shade, sun shafts, glow and the grade. */
export class AtmospherePost {
	settings: PostSettings = { shade: true, bloom: true, grid: 0 };
	readonly shaft = new Color();
	readonly shadeTint = new Color(0.25, 0.2, 0.42);
	readonly grade = new Vector3(1, 1, 0);
	glow = 1;
	private readonly quad = new Mesh(new PlaneGeometry(2, 2));
	private readonly ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
	private readonly size = new Vector2();
	private readonly color: WebGLRenderTarget;
	private readonly world: WebGLRenderTarget;
	private readonly shade: WebGLRenderTarget;
	private readonly shadeB: WebGLRenderTarget;
	private readonly blooms: [WebGLRenderTarget, WebGLRenderTarget][];
	private readonly passes;

	constructor(private readonly renderer: WebGLRenderer) {
		const depth = () => {
			const t = new DepthTexture(1, 1, UnsignedIntType);
			t.minFilter = t.magFilter = NearestFilter;
			return t;
		};
		this.color = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, depthTexture: depth() });
		this.world = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: depth() });
		const flat = () => new WebGLRenderTarget(1, 1, { type: UnsignedByteType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
		const hdr = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
		this.shade = flat();
		this.shadeB = flat();
		this.blooms = [
			[hdr(), hdr()],
			[hdr(), hdr()],
			[hdr(), hdr()],
		];
		const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, extra = {}) =>
			new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: NoBlending, ...extra });
		const space = { tDepth: { value: null }, invProj: { value: new Matrix4() }, camWorld: { value: new Matrix4() } };
		this.passes = {
			occlude: pass(OCCLUDE, { ...ATMOSPHERE, ...space, px: { value: new Vector2() }, aspectScale: { value: 1 } }),
			smooth: pass(SMOOTH, { tSrc: { value: null }, px: { value: new Vector2() } }),
			bright: pass(BRIGHT, { tSrc: { value: null }, px: { value: new Vector2() } }),
			blur: pass(BLUR, { tSrc: { value: null }, along: { value: new Vector2() } }),
			lay: pass(LAY, { tColor: { value: null }, tDepth: { value: null } }, { depthTest: true, depthWrite: true, depthFunc: 1 }),
			finish: pass(FINISH, {
				...ATMOSPHERE,
				...space,
				tColor: { value: null },
				tShade: { value: null },
				tBloomA: { value: null },
				tBloomB: { value: null },
				tBloomC: { value: null },
				px: { value: new Vector2() },
				shaftColor: { value: this.shaft },
				shadeColor: { value: this.shadeTint },
				useShade: { value: 1 },
				bloom: { value: 1 },
				grade: { value: this.grade },
				grid: { value: new Vector2() },
			}),
		};
		this.quad.frustumCulled = false;
	}

	private run(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
		this.quad.material = material;
		this.renderer.setRenderTarget(target);
		this.renderer.render(this.quad as unknown as Scene, this.ortho);
	}

	render(scene: Scene, camera: PerspectiveCamera): void {
		const { renderer, passes, settings } = this;
		const mapping = renderer.toneMapping;
		const autoClear = renderer.autoClear;
		renderer.toneMapping = NoToneMapping;
		renderer.getDrawingBufferSize(this.size);
		const { x: w, y: h } = this.size;
		this.color.setSize(w, h);

		if (settings.grid > 0) {
			const gw = settings.grid;
			const gh = Math.round((gw * h) / w);
			this.world.setSize(gw, gh);
			// Move the eye in whole grid pixels (true at the heir's distance only), or every step would crawl.
			const step = (2 * Math.tan((camera.fov * Math.PI) / 360) * 16.5) / gh;
			camera.position.x = Math.round(camera.position.x / step) * step;
			camera.position.z = Math.round(camera.position.z / step) * step;
			camera.updateMatrixWorld();
			// Prototype only: one full draw first, so the shadow map holds the figures too.
			renderer.setRenderTarget(this.color);
			renderer.render(scene, camera);
			renderer.shadowMap.autoUpdate = false;
			camera.layers.set(0);
			renderer.setRenderTarget(this.world);
			renderer.render(scene, camera);
			passes.lay.uniforms.tColor!.value = this.world.texture;
			passes.lay.uniforms.tDepth!.value = this.world.depthTexture;
			this.run(passes.lay, this.color);
			camera.layers.set(FIGURES);
			renderer.autoClear = false;
			const { background } = scene;
			scene.background = null;
			const dither = ATMOSPHERE.atmDither.value;
			renderer.render(scene, camera);
			ATMOSPHERE.atmDither.value = dither;
			renderer.shadowMap.autoUpdate = true;
			scene.background = background;
			renderer.autoClear = autoClear;
			camera.layers.set(0);
			camera.layers.enable(FIGURES);
		} else {
			renderer.setRenderTarget(this.color);
			renderer.render(scene, camera);
		}

		const depth = this.color.depthTexture;
		for (const m of [passes.occlude, passes.finish]) {
			m.uniforms.tDepth!.value = depth;
			(m.uniforms.invProj!.value as Matrix4).copy(camera.projectionMatrixInverse);
			(m.uniforms.camWorld!.value as Matrix4).copy(camera.matrixWorld);
		}
		if (settings.shade) {
			const sw = Math.ceil(w / 2);
			const sh = Math.ceil(h / 2);
			this.shade.setSize(sw, sh);
			this.shadeB.setSize(sw, sh);
			const u = passes.occlude.uniforms;
			(u.px!.value as Vector2).set(1 / sw, 1 / sh);
			u.aspectScale!.value = camera.projectionMatrix.elements[5]! / 2;
			// The pass draws with its own camera, so the eye comes from the matrix.
			this.ortho.position.setFromMatrixPosition(camera.matrixWorld);
			this.ortho.updateMatrixWorld();
			this.run(passes.occlude, this.shade);
			passes.smooth.uniforms.tSrc!.value = this.shade.texture;
			(passes.smooth.uniforms.px!.value as Vector2).set(1 / sw, 1 / sh);
			this.run(passes.smooth, this.shadeB);
		}
		if (settings.bloom) {
			let src = this.color.texture;
			let bw = w;
			let bh = h;
			this.blooms.forEach(([a, b], i) => {
				const from = i === 0 ? passes.bright : passes.smooth;
				const pw = bw;
				const ph = bh;
				bw = Math.max(1, Math.round(w / 4 / 2 ** (i * 1.5)));
				bh = Math.max(1, Math.round(h / 4 / 2 ** (i * 1.5)));
				a.setSize(bw, bh);
				b.setSize(bw, bh);
				if (i === 0) {
					from.uniforms.tSrc!.value = src;
					(from.uniforms.px!.value as Vector2).set(1 / pw, 1 / ph);
					this.run(from, b);
				}
				const blur = passes.blur.uniforms;
				blur.tSrc!.value = i === 0 ? b.texture : src;
				(blur.along!.value as Vector2).set(1 / bw, 0);
				this.run(passes.blur, a);
				blur.tSrc!.value = a.texture;
				(blur.along!.value as Vector2).set(0, 1 / bh);
				this.run(passes.blur, b);
				src = b.texture;
			});
		}
		const f = passes.finish.uniforms;
		f.tColor!.value = this.color.texture;
		f.tShade!.value = this.shadeB.texture;
		f.tBloomA!.value = this.blooms[0]![1].texture;
		f.tBloomB!.value = this.blooms[1]![1].texture;
		f.tBloomC!.value = this.blooms[2]![1].texture;
		f.useShade!.value = settings.shade ? 1 : 0;
		f.bloom!.value = settings.bloom ? this.glow : 0;
		this.run(passes.finish, null);
		renderer.toneMapping = mapping;
	}
}
