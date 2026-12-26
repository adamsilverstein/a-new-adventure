import {
	Color,
	DepthTexture,
	HalfFloatType,
	LinearFilter,
	Matrix4,
	Mesh,
	NearestFilter,
	NoBlending,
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
import { ATMOSPHERE, ATMOSPHERE_GLSL, MUTE_GLSL } from './atmosphere';
import type { Mood } from './moods';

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

/** Half-size pass, a third from 1.5x up: contact shade in r, sun shafts in g, view depth in b for the blur. */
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
	for (int i = 0; i < 7; i++) {
		float k = (float(i) + 0.5) / 7.0;
		float a = (k * 3.0 + turn) * 6.28318;
		vec2 o = vec2(cos(a), sin(a)) * reach * (0.12 + 0.88 * k);
		vec3 s = viewAt(vUv + o * vec2(px.x / px.y, 1.0)) - v;
		float len2 = dot(s, s);
		shade += max(dot(s, n) - 0.03, 0.0) / (len2 + 0.02) * smoothstep(radius * radius * 1.6, radius * radius * 0.3, len2);
	}
	shade = clamp(1.0 - shade * 0.243, 0.0, 1.0);

	// Sun through gaps in the canopy, summed along the view ray over the lowest metres.
	vec3 w = (camWorld * vec4(v, 1.0)).xyz;
	vec3 toEye = normalize(cameraPosition - w);
	float top = 6.0;
	float span = clamp((top - w.y) / max(toEye.y, 0.2), 0.0, 9.0);
	float beam = 0.0;
	for (int i = 0; i < 5; i++) {
		float t = (float(i) + turn) / 5.0;
		vec3 p = w + toEye * span * t;
		float gate = atmGate(p);
		// Only the clear gaps make a beam, and it fades towards the crowns.
		beam += smoothstep(0.45, 1.0, gate) * (1.0 - t * 0.6);
	}
	beam *= span / 45.0 * (1.0 - 0.45 * atmCalm(w)) * step(0.001, atmGobo.y);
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
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tShade;
uniform sampler2D tBloomA;
uniform sampler2D tBloomB;
uniform sampler2D tBloomC;
uniform vec3 shaftColor;
uniform vec3 shadeColor;
uniform float useShade;
uniform float bloom;
/** Saturation, contrast, vignette. */
uniform vec3 grade;
${MUTE_GLSL}
// Khronos PBR Neutral, the renderer's own tone map (NeutralToneMapping).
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
	vec4 drawn = texture2D(tColor, vUv);
	vec3 c = drawn.rgb;
	if (useShade > 0.5) {
		vec2 s = texture2D(tShade, vUv).rg;
		c *= mix(shadeColor, vec3(1.0), max(s.r, clamp(drawn.a, 0.0, 1.0)));
		c += shaftColor * smoothstep(0.22, 0.8, s.g) * (1.0 - clamp(drawn.a, 0.0, 1.0));
	}
	if (bloom > 0.0) c += (texture2D(tBloomA, vUv).rgb * 0.5 + texture2D(tBloomB, vUv).rgb * 0.7 + texture2D(tBloomC, vUv).rgb * 0.8) * bloom;
	c = atmMute(c, grade.x);
	vec2 e = vUv - 0.5;
	c *= 1.0 - grade.z * smoothstep(0.22, 0.75, dot(e, e) * 1.6);
	c = toSrgb(clamp(neutral(c), 0.0, 1.0));
	c = clamp((c - 0.4) * grade.y + 0.4, 0.0, 1.0);
	// Half a step of noise, so smooth mist never bands in 8 bits.
	float n = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
	gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
}
`;

export interface PostSettings {
	/** Contact shade and sun shafts: the dearest pass. */
	shade: boolean;
	/** Glow round flames, lamps and glints. */
	bloom: boolean;
}

/** Whether this browser can draw into the 16-bit colour the passes need. Without it the game draws straight to the canvas. */
export function canPost(renderer: WebGLRenderer): boolean {
	return renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
}

/** The atmosphere's screen passes: contact shade, sun shafts, glow and the grade. */
export class AtmospherePost {
	settings: PostSettings = { shade: true, bloom: true };
	private readonly quad = new Mesh(new PlaneGeometry(2, 2));
	private readonly ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
	private readonly size = new Vector2();
	private readonly color: WebGLRenderTarget;
	private readonly shade: WebGLRenderTarget;
	private readonly shadeB: WebGLRenderTarget;
	private readonly blooms: [WebGLRenderTarget, WebGLRenderTarget][];
	private readonly passes;

	constructor(private readonly renderer: WebGLRenderer) {
		const depth = new DepthTexture(1, 1, UnsignedIntType);
		depth.minFilter = depth.magFilter = NearestFilter;
		this.color = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, depthTexture: depth });
		const flat = () => new WebGLRenderTarget(1, 1, { type: UnsignedByteType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
		const hdr = (): WebGLRenderTarget => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
		this.shade = flat();
		this.shadeB = flat();
		this.blooms = [
			[hdr(), hdr()],
			[hdr(), hdr()],
			[hdr(), hdr()],
		];
		const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>) =>
			new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: NoBlending });
		this.passes = {
			occlude: pass(OCCLUDE, { ...ATMOSPHERE, tDepth: { value: depth }, invProj: { value: new Matrix4() }, camWorld: { value: new Matrix4() }, px: { value: new Vector2() }, aspectScale: { value: 1 } }),
			smooth: pass(SMOOTH, { tSrc: { value: this.shade.texture }, px: { value: new Vector2() } }),
			bright: pass(BRIGHT, { tSrc: { value: this.color.texture }, px: { value: new Vector2() } }),
			blur: pass(BLUR, { tSrc: { value: null }, along: { value: new Vector2() } }),
			finish: pass(FINISH, {
				tColor: { value: this.color.texture },
				tShade: { value: this.shadeB.texture },
				tBloomA: { value: this.blooms[0]![1].texture },
				tBloomB: { value: this.blooms[1]![1].texture },
				tBloomC: { value: this.blooms[2]![1].texture },
				shaftColor: { value: new Color() },
				shadeColor: { value: new Color() },
				useShade: { value: 1 },
				bloom: { value: 1 },
				grade: { value: new Vector3() },
			}),
		};
		this.quad.frustumCulled = false;
	}

	/** Take on a mood's shafts, glow and grade. */
	setMood(m: Mood): void {
		const u = this.passes.finish.uniforms;
		(u.shaftColor!.value as Color).copy(m.shaft).multiplyScalar(m.shaftStrength);
		(u.shadeColor!.value as Color).copy(m.ramp[0]!).multiplyScalar(0.7);
		(u.grade!.value as Vector3).set(m.saturation, m.contrast, m.vignette);
		this.bloom = m.bloom;
	}
	private bloom = 1;

	private run(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
		this.quad.material = material;
		this.renderer.setRenderTarget(target);
		this.renderer.render(this.quad, this.ortho);
	}

	render(scene: Scene, camera: PerspectiveCamera): void {
		const { renderer, passes, settings } = this;
		renderer.getDrawingBufferSize(this.size);
		const { x: w, y: h } = this.size;
		// Small pixels need fewer samples for the same smooth edge.
		const samples = renderer.getPixelRatio() > 1.5 ? 2 : 4;
		if (this.color.samples !== samples) {
			this.color.dispose();
			this.color.samples = samples;
		}
		this.color.setSize(w, h);
		renderer.setRenderTarget(this.color);
		renderer.render(scene, camera);

		if (settings.shade) {
			// Soft and blurred, so a sharp screen loses nothing at a third.
			const by = renderer.getPixelRatio() >= 1.5 ? 3 : 2;
			const sw = Math.ceil(w / by);
			const sh = Math.ceil(h / by);
			this.shade.setSize(sw, sh);
			this.shadeB.setSize(sw, sh);
			const u = passes.occlude.uniforms;
			(u.invProj!.value as Matrix4).copy(camera.projectionMatrixInverse);
			(u.camWorld!.value as Matrix4).copy(camera.matrixWorld);
			(u.px!.value as Vector2).set(1 / sw, 1 / sh);
			u.aspectScale!.value = camera.projectionMatrix.elements[5]! / 2;
			// The shader reads the eye from the camera it is drawn with.
			this.ortho.position.setFromMatrixPosition(camera.matrixWorld);
			this.ortho.updateMatrixWorld();
			this.run(passes.occlude, this.shade);
			(passes.smooth.uniforms.px!.value as Vector2).set(1 / sw, 1 / sh);
			this.run(passes.smooth, this.shadeB);
		}
		if (settings.bloom) this.glow(w, h);
		const f = passes.finish.uniforms;
		f.useShade!.value = settings.shade ? 1 : 0;
		f.bloom!.value = settings.bloom ? this.bloom : 0;
		this.run(passes.finish, null);
	}

	/** Pick out what is brighter than white and blur it at a quarter, a tenth and a thirtieth of the size. */
	private glow(w: number, h: number): void {
		const { passes } = this;
		let from: WebGLRenderTarget | null = null;
		this.blooms.forEach(([a, b], i) => {
			const bw = Math.max(1, Math.round(w / 4 / 2 ** (i * 1.5)));
			const bh = Math.max(1, Math.round(h / 4 / 2 ** (i * 1.5)));
			a.setSize(bw, bh);
			b.setSize(bw, bh);
			if (!from) {
				(passes.bright.uniforms.px!.value as Vector2).set(1 / w, 1 / h);
				this.run(passes.bright, b);
				from = b;
			}
			const blur = passes.blur.uniforms;
			blur.tSrc!.value = from.texture;
			(blur.along!.value as Vector2).set(1 / bw, 0);
			this.run(passes.blur, a);
			blur.tSrc!.value = a.texture;
			(blur.along!.value as Vector2).set(0, 1 / bh);
			this.run(passes.blur, b);
			from = b;
		});
	}

	dispose(): void {
		this.color.depthTexture?.dispose();
		for (const t of [this.color, this.shade, this.shadeB, ...this.blooms.flat()]) t.dispose();
		for (const m of Object.values(this.passes)) m.dispose();
		this.quad.geometry.dispose();
	}
}
