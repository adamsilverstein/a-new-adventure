import type * as RiverArt from '@art/kit/river/ebb/index';
import type { Rng } from '@core/rng';
import { Group, Vector3 } from 'three';
import type { BlockDef } from '../world/rooms';

/**
 * Old Tollan calls the river (#778): as his club sticks in the deck, a wave
 * breaks down each side of the bridge, from behind him to past where the heir
 * can stand. It says "now" and nothing more: it hurts nobody, keeps off the
 * deck, and is over before the club comes loose.
 */

/** Seconds of it: up, down, and over. Within `TROLL.slam.stuck` (tested). */
export const SURGE = { up: 0.35, down: 1.2, over: 1.65 } as const;
/** Seconds it takes to go when the club comes free early, above all by his yield. */
export const SINKS = 0.3;
/** Metres from the water to the crest: well over the rails, and a swell that stays under the deck. */
const TALL = 4.3;
const LOW = 1.35;
/** Metres along the bridge, from behind him, at this many a second. */
const BEHIND = 3.4;
const SPEED = 4.6;
/** What the wave's own crest stands at (`riverWave`), and how far ahead of it its foot runs out. */
const MODEL = 2.9;
const FOOT = 2.4;
/** How far short of the bridge's side the water ends: the wave spills 1.15 past its reach. */
const SPILL = 1.3;
/** The foam's brightness: at full white the crests would outshine him. */
const WHITE = 0.78;

/** Which clubs of a fight bring the great wave: the first, and the first with half his health gone. */
export interface SurgeTurn {
	any: boolean;
	half: boolean;
}
export const newSurgeTurn = (): SurgeTurn => ({ any: false, half: false });

/** The club has stuck, with `share` of his health left: whether this one is a great wave. Marks its turn. */
export function greatSurge(turn: SurgeTurn, share: number): boolean {
	const great = !turn.any || (share <= 0.5 && !turn.half);
	turn.any = true;
	if (share <= 0.5) turn.half = true;
	return great;
}

const smooth = (v: number) => {
	const k = Math.min(1, Math.max(0, v));
	return k * k * (3 - 2 * k);
};

/** `t` seconds in: how much of its height it has, 0..1, and metres its crest has run. Null once it is over. */
export function surgeAt(t: number): { rise: number; run: number } | null {
	if (t < 0 || t >= SURGE.over) return null;
	return { rise: smooth(t / SURGE.up) * (1 - smooth((t - SURGE.down) / (SURGE.over - SURGE.down))), run: t * SPEED };
}

/** The river on each side of the bridge, running its length. */
export function besideBridge(blocks: readonly BlockDef[]): BlockDef[] {
	return blocks.filter((b) => b.kind === 'water' && b.d > b.w * 3);
}

export interface Surge {
	group: Group;
	/** Break beside `z`, tall or low. `still`: no spray and no chop, for reduced motion. */
	start(z: number, great: boolean, still: boolean): void;
	/** Gone at once. */
	stop(): void;
	/** The opening ended early: back into the river over `SINKS` seconds, from however high it stands. */
	sink(): void;
	/** Once a frame, in game time. */
	frame(dt: number): void;
	/** Thin the spray for a slower machine: a `quality:changed` level. */
	setLevel(level: number): void;
	/** `share`: of its spray, 1 for all of it. */
	stats(): { share: number; warm: boolean; t: number | null; great: boolean; crest: number };
	dispose(): void;
}

/** `surface`: how high the water lies, under the deck. */
export function createSurge(art: Pick<typeof RiverArt, 'riverWave' | 'createSpray'>, rng: Rng, river: readonly BlockDef[], surface: number): Surge {
	const group = new Group();
	group.name = 'guardian:surge';
	const spray = art.createSpray(rng);
	const south = Math.max(...river.map((b) => b.z + b.d / 2));
	const sides = river.map((b) => {
		const side = Math.sign(b.x);
		// Each wave runs towards -x in its own space and spills over its +z side: turned to run south, and spilling towards the bridge.
		const outer = Math.abs(b.x) + b.w / 2;
		const inner = Math.abs(b.x) - b.w / 2;
		const wave = art.riverWave({ x0: -b.z - b.d / 2, x1: -b.z + b.d / 2, z0: -outer + 0.4, z1: -inner - SPILL }, WHITE);
		wave.mesh.castShadow = false;
		const turn = new Group();
		turn.rotation.y = Math.PI / 2;
		turn.scale.z = -side;
		turn.position.y = surface;
		turn.add(wave.mesh);
		group.add(turn);
		return { side, wave, turn };
	});
	group.add(spray.group);
	group.traverse((o) => (o.userData.noCutaway = true));

	let t: number | null = null;
	let great = false;
	let still = false;
	let from = 0;
	let crest = 0;
	let due = 0;
	/** Seconds it has been sinking, or null. */
	let sunk: number | null = null;
	let share = 1;
	// Drawn a few times as the room opens, too small to see, so no shader is built in the fight.
	let warming = 3;
	const at = new Vector3();
	const v = new Vector3();

	const pose = (seconds: number, rise: number) => {
		for (const { side, wave, turn } of sides) {
			turn.scale.y = (great ? TALL : LOW) / MODEL;
			wave.pose({
				head: -crest,
				// Ahead along the bridge, trailing towards the banks.
				crestAt: (z) => -crest + (Math.abs(z) - 3) * 0.22 + side * 0.2,
				bedY: () => 0,
				t: seconds + side * 0.37 + 1,
				rise,
				// The river heaped up behind it, and back under its own surface.
				level: 0.22 * rise - 0.2,
				foam: 0.75 * smooth(rise * 1.6),
				still,
			});
		}
	};

	const throwSpray = (dt: number, rise: number) => {
		due += dt * (great ? 190 : 60) * rise;
		for (; due >= 1; due--) {
			const { side, wave, turn } = sides[rng.next() < 0.5 ? 0 : sides.length - 1]!;
			const foot = rng.next() < 0.3;
			// Not from the end by the bridge, and thrown away from it.
			(foot ? wave.foot : wave.lip)(rng.next() * 0.7, at);
			turn.localToWorld(at);
			if (foot) spray.puff(at, v.set(side * rng.range(0, 0.6), rng.range(0.4, 1.4), SPEED * 1.1), rng.range(0.12, 0.3), rng.range(0.25, 0.45));
			else spray.drop(at, v.set(side * rng.range(0, 1.6), rng.range(0.6, great ? 3.6 : 1.8), SPEED + rng.range(-1.5, 1.5)), rng.range(0.05, 0.12));
		}
	};

	const stop = () => {
		t = sunk = null;
		due = 0;
		spray.clear();
		group.visible = false;
	};

	return {
		group,
		start(z, tall, quiet) {
			if (warming > 0) return;
			stop();
			t = 0;
			great = tall;
			still = quiet;
			// Its foot stays short of the wall at the bridge's end.
			from = Math.min(z - BEHIND, south - FOOT - SPEED * SURGE.over);
			group.visible = true;
		},
		stop: () => void (warming === 0 && stop()),
		sink: () => void (t !== null && (sunk ??= 0)),
		frame(dt) {
			if (warming > 0) {
				if (warming === 3) pose(0, 1);
				group.scale.setScalar(1e-4);
				for (const o of spray.group.children as { count?: number }[]) o.count = 1;
				if (--warming > 0) return;
				group.scale.setScalar(1);
				return stop();
			}
			if (t === null) return;
			t += dt;
			const now = surgeAt(t);
			if (sunk !== null) sunk += dt;
			const left = sunk === null ? 1 : 1 - smooth(sunk / SINKS);
			if (!now || left <= 0) return stop();
			crest = from + now.run;
			pose(t, now.rise * left);
			if (!still && sunk === null) throwSpray(dt, now.rise);
			spray.update(dt, () => surface);
		},
		setLevel: (level) => spray.setShare((share = [1, 0.75, 0.45, 0.25][Math.min(3, level)]!)),
		stats: () => ({ share, warm: warming === 0, t, great, crest }),
		dispose() {
			for (const { wave } of sides) wave.dispose();
			spray.dispose();
			group.removeFromParent();
		},
	};
}
