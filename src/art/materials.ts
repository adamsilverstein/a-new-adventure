import { type BufferGeometry, Color, DoubleSide, Float32BufferAttribute, FrontSide, MeshStandardMaterial } from 'three';
import { PALETTE, type PaletteKey } from './palette';
import { withRim } from './rim';

/**
 * Shared, cached materials for the warm storybook look: flat-shaded, matte,
 * no textures. Never mutate one (it is shared by every system); clone it.
 */
export interface MaterialOptions {
	roughness?: number;
	metalness?: number;
	transparent?: boolean;
	opacity?: number;
	emissive?: number;
}

const cache = new Map<string, MeshStandardMaterial>();

/** A shared flat-shaded material in a palette colour. Cached per key and options. */
export function material(key: PaletteKey, options: MaterialOptions = {}): MeshStandardMaterial {
	const id = `${key}:${JSON.stringify(options)}`;
	let m = cache.get(id);
	if (!m) {
		m = new MeshStandardMaterial({
			color: PALETTE[key],
			roughness: options.roughness ?? 0.85,
			metalness: options.metalness ?? 0,
			flatShading: true,
			transparent: options.transparent ?? false,
			opacity: options.opacity ?? 1,
			emissive: options.emissive ?? 0x000000,
		});
		m.name = `art:${key}`;
		cache.set(id, m);
	}
	return m;
}

/**
 * Shared material for vertex-coloured meshes (the heir, kit pieces with baked
 * gradients). `rim` adds the warm heir rim.
 */
export function vertexColourMaterial(rim = false, doubleSided = rim): MeshStandardMaterial {
	const id = `vertex:${rim}:${doubleSided}`;
	let m = cache.get(id);
	if (!m) {
		// Double-sided for the heir's open cape and for cloth.
		m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, flatShading: true, side: doubleSided ? DoubleSide : FrontSide });
		m.name = rim ? 'art:heir' : doubleSided ? 'art:vertex-double' : 'art:vertex';
		if (rim) withRim(m);
		cache.set(id, m);
	}
	return m;
}

/** The common materials by name, for systems that just want "the grass". */
export const materials = {
	get grass() {
		return material('grass');
	},
	get path() {
		return material('path');
	},
	get plaster() {
		return material('plaster');
	},
	get stone() {
		return material('stone');
	},
	get timber() {
		return material('timber');
	},
	get roof() {
		return material('roof');
	},
	get leaf() {
		return material('leaf');
	},
	get bark() {
		return material('bark');
	},
	get water() {
		return material('water', { roughness: 0.25, transparent: true, opacity: 0.8 });
	},
	/** Vertex-coloured, for meshes with a baked `gradient()`. */
	get vertex() {
		return vertexColourMaterial(false);
	},
	/** Vertex-coloured and double-sided: banners, leaves, anything made of planes. */
	get cloth() {
		return vertexColourMaterial(false, true);
	},
	/** Vertex-coloured with the warm rim: the heir and anything that should read like the heir. */
	get heir() {
		return vertexColourMaterial(true);
	},
};

/**
 * Bake a soft vertical gradient into a geometry's vertex colours, from
 * `bottom` at its lowest point to `top` at its highest. Use with
 * `materials.vertex`. This is the storybook "soft gradient" without textures.
 */
export function gradient(geo: BufferGeometry, bottom: number, top: number): BufferGeometry {
	const pos = geo.getAttribute('position');
	geo.computeBoundingBox();
	const box = geo.boundingBox;
	const y0 = box ? box.min.y : 0;
	const span = box ? Math.max(1e-6, box.max.y - y0) : 1;
	const a = new Color(bottom);
	const b = new Color(top);
	const c = new Color();
	const col = new Float32Array(pos.count * 3);
	for (let i = 0; i < pos.count; i++) {
		c.lerpColors(a, b, (pos.getY(i) - y0) / span);
		col.set([c.r, c.g, c.b], i * 3);
	}
	geo.setAttribute('color', new Float32BufferAttribute(col, 3));
	return geo;
}
