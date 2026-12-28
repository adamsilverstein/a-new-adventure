import type { HeirLook } from '@core/types';
import {
	BackSide,
	Color,
	ConeGeometry,
	CylinderGeometry,
	DirectionalLight,
	Float32BufferAttribute,
	HemisphereLight,
	IcosahedronGeometry,
	Mesh,
	MeshBasicMaterial,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	SphereGeometry,
	Euler,
	Quaternion,
} from 'three';
import { param } from '../heir/body';
import { buildHeir, type HeirModel } from '../heir/build';
import type { BoneName } from '../heir/rig';
import { lumpy, Parts } from '../kit/parts';
import { PALETTE } from '../palette';

/**
 * The painted portrait for the generation card, after Defender of the Crown's
 * portrait and castle screens: the new heir, large, in warm low light,
 * a dusk sky, rolling hills and the family's castle on its hill behind.
 * Its own scene, lights and camera; the game's scene is untouched.
 */
export interface PortraitStage {
	scene: Scene;
	camera: PerspectiveCamera;
	heir: HeirModel;
	/** Swap in another heir, keeping the sky, land and lights. */
	setHeir(look: HeirLook): void;
	/** Frame it for a screen this many times as wide as it is tall. */
	fit(aspect: number): void;
	dispose(): void;
}

/**
 * `card`: to the thigh, in the right part of the screen, with the castle over the words in the left.
 * `bust`: head and shoulders, centred and square, for the family tree.
 */
export type PortraitFraming = 'card' | 'bust';

/** The share of the card, from the left, that is for its words; the heir has the rest (#800). */
export const CARD_WORDS = 0.56;
/** Metres of the heir the card shows from top to bottom, for one 1.75 m tall. */
const CARD_SHOWS = 1.22;

type Stance = Partial<Record<BoneName, readonly [number, number, number]>>;

/** How an heir stands on the card, as turns on top of the idle clip's first moments: the family's sword down at the side in all of them. */
const STANCES: readonly Stance[] = [
	// A hand on the brooch, the eyes on the castle.
	{ Head: [0.02, -0.35, 0.04], 'UpperArm.L': [-0.4, -0.85, 0], 'LowerArm.L': [-1.95, 0, 0] },
	// A fist on the hip and the weight on one leg.
	{ Hips: [0, 0.08, 0.07], Spine: [0, 0, -0.06], Chest: [0, 0, -0.05], Head: [0, -0.1, 0.09], 'UpperArm.L': [0.25, 0, 0.62], 'LowerArm.L': [-0.35, 0, -1.55], 'UpperLeg.L': [0, 0, -0.07], 'UpperLeg.R': [0, 0, -0.07] },
	// Both hands down, turned half away with the chin up.
	{ Chest: [-0.05, -0.18, 0], Head: [-0.1, 0.42, -0.03], 'UpperArm.L': [0.1, 0, 0.06] },
	// Both hands on the hilt.
	{ Hips: [0, -0.06, -0.05], Spine: [0, 0, 0.05], Head: [0.06, -0.2, -0.06], 'UpperArm.R': [-0.2, 0.55, 0], 'LowerArm.R': [-0.6, 0, 0], 'Hand.R': [0.55, 0, 0], 'UpperArm.L': [-0.35, -0.75, 0], 'LowerArm.L': [-0.75, 0, 0] },
];
/** An old heir bends over it. */
const BENT: Stance = { Spine: [0.1, 0, 0], Neck: [-0.05, 0, 0] };

/** Put `heir` in the stance that goes with their look. Heirs one or three after each other stand differently, as the cut of their hair does. */
function stand(heir: HeirModel, look: HeirLook): void {
	const stance = STANCES[Math.floor(param(look, 'cut', 0) * STANCES.length) % STANCES.length]!;
	for (const part of [stance, ...(heir.body.age === 'old' ? [BENT] : [])]) {
		for (const [bone, turn] of Object.entries(part) as [BoneName, readonly [number, number, number]][]) heir.rig.bones[bone].quaternion.multiply(new Quaternion().setFromEuler(new Euler(...turn, 'YXZ')));
	}
}

function sky(): Mesh {
	const geo = new SphereGeometry(80, 24, 16);
	const pos = geo.getAttribute('position');
	const col = new Float32Array(pos.count * 3);
	const stops: [number, number][] = [
		[-0.1, 0xffcc77],
		[0.05, 0xff9955],
		[0.12, 0xaa5566],
		// Violet behind the head, so skin and hair stand out from it.
		[0.24, 0x553355],
		[1, 0x1a1a33],
	];
	const c = new Color();
	for (let i = 0; i < pos.count; i++) {
		const y = pos.getY(i) / 80;
		let k = 0;
		while (k < stops.length - 2 && y > stops[k + 1]![0]) k++;
		const [y0, a] = stops[k]!;
		const [y1, b] = stops[k + 1]!;
		c.set(a).lerp(new Color(b), Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));
		col.set([c.r, c.g, c.b], i * 3);
	}
	geo.setAttribute('color', new Float32BufferAttribute(col, 3));
	return new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false }));
}

/** Rolling hills and the castle, as one mesh. */
function landscape(): Mesh {
	const p = new Parts(19);
	for (const [x, z, r, h] of [
		[-34, -58, 26, 9],
		[-12, -66, 30, 10],
		[24, -56, 24, 6],
		[-10, -34, 18, 3],
		[16, -32, 20, 3.5],
	] as const) {
		p.add(lumpy(new SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0.04, x), { color: 0x2a4419, top: 0x779944, at: [x, -1, z], scale: [1, h / r, 0.7] });
	}
	// The castle on the far hill: curtain wall, towers with conical roofs, a keep and a banner.
	const cx = -13;
	const cz = -58;
	const base = 2.5;
	p.add(new CylinderGeometry(7, 7.5, 3, 10, 1, true), { color: 0x998877, top: 0xddccbb, at: [cx, base + 1.5, cz] });
	for (let i = 0; i < 5; i++) {
		const a = (i / 5) * Math.PI * 2 + 0.3;
		const x = cx + Math.sin(a) * 7;
		const z = cz + Math.cos(a) * 7;
		p.add(new CylinderGeometry(1.1, 1.2, 5.5, 8), { color: 0x998877, top: 0xeeddcc, at: [x, base + 2.75, z] });
		p.add(new ConeGeometry(1.5, 2.6, 8), { color: 0x992211, top: 0xcc3322, at: [x, base + 6.8, z] });
	}
	p.add(new CylinderGeometry(2.4, 2.6, 8, 8), { color: 0x998877, top: 0xffeedd, at: [cx, base + 4, cz] });
	p.add(new ConeGeometry(3, 3.4, 8), { color: 0x992211, top: 0xdd3322, at: [cx, base + 9.7, cz] });
	p.add(new PlaneGeometry(1.4, 0.8), { color: PALETTE.family, top: PALETTE.familyGold, at: [cx + 0.75, base + 12.4, cz + 0.1] });
	p.add(new CylinderGeometry(0.05, 0.05, 2.4, 4), { color: 0x33221a, at: [cx, base + 12, cz] });
	// A few trees on the near hills.
	for (let i = 0; i < 9; i++) {
		const x = -26 + i * 6.5 + (i % 2) * 1.5;
		const z = -36 - (i % 3) * 4;
		p.add(new CylinderGeometry(0.2, 0.3, 2, 5), { color: 0x33221a, at: [x, 3, z] });
		p.add(lumpy(new IcosahedronGeometry(1.2, 0), 0.2, i), { color: 0x2a4419, top: 0x99bb55, at: [x, 4.6, z] });
	}
	return p.build('portrait:landscape');
}

/** Build the portrait stage for `look`, framed for the generation card or the family tree. */
export function buildPortrait(look: HeirLook, framing: PortraitFraming = 'card'): PortraitStage {
	const scene = new Scene();
	scene.background = new Color(0x1a1a33);
	scene.add(sky(), landscape());
	// Low gold key from the left, a cool sky fill, and a hot rim from the setting sun behind.
	const key = new DirectionalLight(0xffdfb8, 2.9);
	key.position.set(-4, 3, 5);
	const rim = new DirectionalLight(0xff9955, 1.9);
	rim.position.set(3, 2, -6);
	scene.add(key, rim, new HemisphereLight(0x6f84d8, 0x33264a, 0.75));
	const camera = new PerspectiveCamera(30, framing === 'card' ? 16 / 9 : 1, 0.1, 300);

	const place = (heir: HeirModel, of: HeirLook) => {
		heir.pose('idle', framing === 'card' ? 0 : 0.6);
		scene.add(heir.group);
		const headY = heir.height * 0.88;
		if (framing === 'card') {
			stand(heir, of);
			heir.group.position.set(0, 0, 0);
			heir.group.rotation.y = -0.3;
			// Shown alike big whatever their age: the hair just under the top edge, and as much of a short heir as of a tall one.
			const shows = CARD_SHOWS * (0.35 + (0.65 * heir.height) / 1.75);
			const y = heir.height + 0.07 * shows - shows / 2;
			camera.position.set(0, y, shows / 2 / Math.tan((15 * Math.PI) / 180));
			camera.lookAt(0, y, 0);
		} else {
			// Head and shoulders, a three-quarter turn, the castle hill low behind.
			heir.group.position.set(0, 0, 0);
			heir.group.rotation.y = -0.35;
			camera.position.set(0.05, headY + 0.02, 1.05);
			camera.lookAt(0, headY - 0.06, 0);
		}
		camera.updateProjectionMatrix();
	};

	const stage: PortraitStage = {
		scene,
		camera,
		heir: buildHeir(look),
		setHeir(next) {
			scene.remove(stage.heir.group);
			stage.heir.dispose();
			stage.heir = buildHeir(next);
			place(stage.heir, next);
		},
		fit(aspect) {
			if (camera.aspect === aspect && camera.view) return;
			camera.aspect = aspect;
			// The heir in the middle of their part, the vanishing point with them.
			camera.setViewOffset(aspect, 1, -(CARD_WORDS / 2) * aspect, 0, aspect, 1);
		},
		dispose() {
			stage.heir.dispose();
			scene.remove(stage.heir.group);
			scene.traverse((o) => {
				if (o instanceof Mesh) {
					o.geometry.dispose();
					(o.material as MeshBasicMaterial).dispose?.();
				}
			});
		},
	};
	place(stage.heir, look);
	return stage;
}
