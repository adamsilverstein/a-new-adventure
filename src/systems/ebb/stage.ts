import { buildGlint } from '@art/glint';
import type * as EbbArt from '@art/kit/river/ebb/index';
import type { GameContext } from '@core/context';
import { Rng } from '@core/rng';
import { Group, Mesh, type Object3D, Vector3 } from 'three';
import type { BlockDef } from '../world/rooms';
import { crestAt, EBB, type EbbRoom, type Phase, type Reach } from './rules';

/** What a frame of it is drawn from. */
export interface View {
	phase: Phase;
	/** Seconds into the phase, and 0 to 1 through it. */
	t: number;
	k: number;
	head: number;
	opened: boolean;
	heir: { x: number; z: number } | null;
	/** Reduced motion. */
	still: boolean;
}

/** The river's bed, what lies on it and the wave: everything the event looks like. */
export interface Stage {
	/** Height the ground is drawn at, 0 off the bed and on the jetty. */
	ground(x: number, z: number): number;
	/** Where the far bank rises out of the bed, z. Too steep and wet to climb. */
	foot(x: number): number;
	/** Height of the crest at z. */
	crest(z: number): number;
	/** Every one of its shaders has been drawn once. */
	readonly warm: boolean;
	/** Thin the spray and the fish for a slower machine: a `quality:changed` level. */
	setLevel(level: number): void;
	/** Water thrown up round a spot. */
	splash(x: number, y: number, z: number, strength: number): void;
	/** The crest breaks on the bank beside an heir who has only just got there, and comes down over them. */
	drench(x: number, z: number): void;
	/** Once a frame, `dt` in game time. `view` is null while nothing is happening. */
	frame(dt: number, view: View | null): void;
	stats(): { warm: boolean; drops: number; fish: number; wave: boolean };
	dispose(): void;
}

const smooth = (k: number) => {
	const c = Math.min(1, Math.max(0, k));
	return c * c * (3 - 2 * c);
};
/** The water's slope as it runs off to the east, and where its surface starts and ends, metres. */
const SLOPE = 0.055;
const EMPTY = -1.15;
/** How far down the wreck lies before the water gives it up. */
const SUNK = 2.9;

/** Its water, mud, spray and fish, for their shaders to be built before the heir gets to the river. */
export function ebbFirsts(art: typeof EbbArt): Object3D[] {
	const reach: Reach = { x0: -1, x1: 1, z0: -1, z1: 1 };
	const rng = new Rng(1);
	return [art.riverBed({ w: 2, d: 2, water: [{ x: 0, z: 0, w: 2, d: 2, along: 'x' }], banks: [], posts: [], stones: [] }, reach, 1).mesh, art.riverWave(reach).mesh, art.createSpray(rng).group, art.createShoal(rng).mesh];
}

export function createStage(ctx: GameContext, art: typeof EbbArt, room: EbbRoom, reach: Reach, planks: readonly BlockDef[], seed: number): Stage | null {
	const layout = art.shownStream();
	if (!layout) return null;
	const rng = new Rng(seed).fork('ebb');
	const group = new Group();
	group.name = 'ebb';
	const bed = art.riverBed(layout, reach, seed % 97);
	art.bedUnder((x, z) => bed.y(x, z));
	const wave = art.riverWave(reach);
	const spray = art.createSpray(rng);
	const shoal = art.createShoal(rng);
	const hulk = art.wreck(3);
	const box = art.chest({ family: false, seed: 41 });
	const bank = art.farBank(reach, bed.y, planks, seed % 89);
	const shore = art.nearBank(reach, bed.y, seed % 89);
	const glint = buildGlint(false, false);
	glint.group.scale.setScalar(0.62);
	const chest = new Group();
	chest.name = 'ebb:chest';
	chest.add(box.group);
	const pieces = [bed.mesh, bank.group, shore, wave.mesh, spray.group, shoal.mesh, hulk, chest, glint.group];
	group.add(...pieces);
	group.traverse((o) => (o.userData.noCutaway = true));
	ctx.scene.add(group);

	const trenches: Mesh[] = [];
	ctx.scene.traverse((o) => o instanceof Mesh && o.userData.trench && trenches.push(o));
	const dry = (on: boolean) => trenches.forEach((m) => (m.visible = !on));

	const rest = { hulk: bed.y(room.wreck.x, room.wreck.z), chest: bed.y(room.chest.x, room.chest.z) };
	/** Frames left of drawing everything once, too small to see. */
	let warming = 3;
	let clock = 0;
	let was: Phase | null = null;
	let owed = 0;
	let level = 0;
	let lid = 0;
	/** When the wave struck the wreck, on `clock`. */
	let struck: number | null = null;
	const at = new Vector3();
	const v = new Vector3();

	const ground = (x: number, z: number) => {
		const bare = bed.y(x, z);
		if (bare === 0) return 0;
		const y = Math.min(0, Math.max(bare, bank.y(x, z)));
		// Up onto the boards of the jetty, over a short step.
		for (const p of planks) {
			const off = Math.max(Math.abs(x - p.x) - p.w / 2, Math.abs(z - p.z) - p.d / 2);
			if (off < 0.3) return y * Math.max(0, off / 0.3);
		}
		return y;
	};
	/** The mud is heaped up round the stones along the far side too: they belong to the bank. */
	const foot = (x: number) => {
		let z = bank.foot(x);
		for (const s of layout.stones) if (s.z < (reach.z0 + reach.z1) / 2 && Math.abs(x - s.x) < s.r + 0.25) z = Math.max(z, s.z + s.r + 0.2);
		return z;
	};
	const share = () => [1, 0.75, 0.45, 0.25][Math.min(3, level)]!;

	function fill(): void {
		const spots: { x: number; z: number }[] = [];
		const count = Math.max(4, Math.round(art.FISH * (level >= 2 ? 0.5 : 1)));
		for (let tries = 0; spots.length < count && tries < 200; tries++) {
			const p = { x: rng.range(reach.x0 + 1, reach.x1 - 1), z: rng.range(reach.z0 + 0.8, reach.z1 - 0.5) };
			const clear = Math.hypot((p.x - room.wreck.x) / 3.2, (p.z - room.wreck.z) / 1.2) > 1 && Math.hypot(p.x - room.chest.x, p.z - room.chest.z) > 1.1;
			if (clear && !planks.some((b) => Math.abs(p.x - b.x) < b.w / 2 + 0.4 && Math.abs(p.z - b.z) < b.d / 2 + 0.4) && spots.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 0.9)) spots.push(p);
		}
		shoal.strand(spots);
	}

	/** The surface at x while it drains, `k` of the way. */
	const surface = (x: number, k: number) => {
		const from = SLOPE * reach.x1;
		return from + (EMPTY - SLOPE * reach.x1 - from) * k + SLOPE * x;
	};

	function splash(x: number, y: number, z: number, strength: number): void {
		const n = Math.round(26 * strength);
		for (let i = 0; i < n; i++) {
			const a = rng.range(0, Math.PI * 2);
			const out = rng.range(0.5, 3.2) * strength;
			spray.drop(at.set(x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3), v.set(Math.cos(a) * out, rng.range(2.5, 6.5) * Math.sqrt(strength), Math.sin(a) * out), rng.range(0.07, 0.17));
		}
		for (let i = 0; i < 9 * strength; i++) spray.puff(at.set(x + rng.range(-0.5, 0.5), y, z + rng.range(-0.5, 0.5)), v.set(rng.range(-1.5, 1.5), rng.range(1, 3), rng.range(-1.5, 1.5)), rng.range(0.25, 0.6), rng.range(0.5, 0.9));
	}

	function drench(x: number, z: number): void {
		for (let i = 0; i < 90; i++) {
			at.set(x + rng.range(0.4, 2.4), rng.range(0.6, 2.2), z - rng.range(0.6, 1.6));
			spray.drop(at, v.set(rng.range(-5, -1.5), rng.range(2.5, 6), rng.range(1.2, 3.6)), rng.range(0.07, 0.17));
		}
		for (let i = 0; i < 16; i++) spray.puff(at.set(x + rng.range(0.3, 1.8), rng.range(0.3, 1.8), z - rng.range(0.7, 1.4)), v.set(rng.range(-3, -1), rng.range(1, 3), rng.range(0.6, 2)), rng.range(0.25, 0.55), rng.range(0.4, 0.8));
	}

	/** Do `each` about `rate` times a second. */
	function often(dt: number, rate: number, each: () => void): void {
		owed += dt * rate;
		for (; owed >= 1; owed--) each();
	}

	function enter(phase: Phase): void {
		owed = 0;
		if (phase === 'draw') fill();
		if (phase === 'settle') art.drawDown(null);
	}

	function drawWater(view: View, dt: number): void {
		const { phase, k, still } = view;
		const draining = phase === 'draw';
		if (phase === 'hush') return art.drawDown(null);
		if (phase === 'settle') return;
		const down = draining ? k ** 0.85 : 1;
		art.drawDown({ level: surface(0, down), alongX: SLOPE, alongZ: 0, edge: draining ? smooth(k * 5) : 1 });
		// Dries a little while it lies open; the roar shakes water back up through it.
		bed.setWet(draining ? 1 : phase === 'open' ? 1 - 0.45 * smooth(view.t / 7) : 0.6);
		if (!draining || still) return;
		// Water spilling off the wreck as it comes clear.
		often(dt, k > 0.12 && k < 0.95 ? 70 : 0, () => {
			at.set(room.wreck.x + rng.range(-2.6, 2.6), hulk.position.y + rng.range(0.7, 1.4), room.wreck.z + rng.range(-0.6, 0.9));
			if (at.y > surface(at.x, down)) spray.drop(at, v.set(rng.range(-0.6, 0.6), rng.range(-0.2, 1), rng.range(0.2, 1.4)), rng.range(0.05, 0.11));
		});
	}

	function drawWreck(view: View, dt: number): void {
		const { phase, k, head, still } = view;
		const before = phase === 'hush';
		hulk.visible = chest.visible = !before && phase !== 'settle';
		glint.animate(clock, (phase === 'open' || phase === 'roar' || (phase === 'draw' && k > 0.8)) && !view.opened);
		if (!hulk.visible) return;
		const up = phase === 'draw' ? smooth((k - 0.05) / 0.6) : 1;
		// It heaves up out of the water as that falls away from it, and settles.
		const heave = still ? 0 : Math.sin(up * Math.PI) * 0.09;
		hulk.position.set(room.wreck.x, rest.hulk - SUNK * (1 - up), room.wreck.z);
		hulk.rotation.set(heave, 0, heave * 0.7);
		chest.position.set(room.chest.x, rest.chest - 1.2 * (1 - smooth((k - 0.25) / 0.4)) * (phase === 'draw' ? 1 : 0), room.chest.z);
		chest.rotation.set(0.05, -0.25, 0.1);
		glint.group.position.set(room.chest.x, rest.chest, room.chest.z);
		lid += ((view.opened ? 1 : 0) - lid) * Math.min(1, dt * 14);
		box.open(lid);
		if (phase !== 'wave') return void (struck = null);
		const front = crestAt(head, room.wreck.z, reach);
		if (struck === null && front < room.wreck.x + 2.4) {
			struck = clock;
			if (!still) for (let i = 0; i < 4; i++) splash(room.wreck.x + 2.6 - i * 1.5, 1, room.wreck.z + 0.4, 1.5);
		}
		if (struck === null) return;
		// Picked up, rolled over and swallowed.
		const age = clock - struck;
		const roll = smooth(age / 0.9);
		hulk.position.x = room.wreck.x - 3.4 * roll;
		hulk.position.y = rest.hulk + Math.sin(Math.min(1, age / 0.9) * Math.PI) * 1.5 - 3 * smooth((age - 0.45) / 0.6);
		hulk.rotation.set(1.5 * roll, 0.8 * roll, 0.9 * roll);
		const chestAge = Math.max(0, room.chest.x + 0.4 - crestAt(head, room.chest.z, reach)) / EBB.speed;
		chest.position.x -= Math.min(1, chestAge) * 4;
		chest.position.y += Math.sin(Math.min(1, chestAge / 0.6) * Math.PI) * 1.1 - 3 * smooth((chestAge - 0.4) / 0.4);
		chest.rotation.z = chestAge * 6;
		if (age > 1.2) hulk.visible = false;
		if (chestAge > 0.9) chest.visible = false;
	}

	/** The first sign of it: spume and leaves of spray driven in ahead, from the end of the bed. */
	function drawRoar(view: View, dt: number): void {
		if (view.still) return;
		const { k } = view;
		often(dt, 40 + 160 * k, () => {
			const z = rng.range(reach.z0, reach.z1);
			at.set(reach.x1 + rng.range(-0.4, 1), rng.range(0, 1.6 + k), z);
			if (rng.next() < 0.3) spray.puff(at, v.set(rng.range(-5, -2), rng.range(0.5, 2), rng.range(-0.5, 0.5)), rng.range(0.14, 0.3 + k * 0.25), rng.range(0.5, 0.9));
			else spray.drop(at, v.set(rng.range(-9, -4), rng.range(1, 4), rng.range(-1, 1)), rng.range(0.06, 0.13));
		});
	}

	function drawWave(view: View, dt: number): void {
		const { phase, still, head } = view;
		const on = phase === 'wave' || phase === 'settle';
		wave.mesh.visible = on;
		if (!on) return;
		const settled = phase === 'settle' ? view.k : 0;
		wave.pose({
			head,
			crestAt: (z) => crestAt(head, z, reach),
			bedY: bed.y,
			t: phase === 'wave' ? view.t : view.t + 10,
			rise: phase === 'wave' ? smooth((view.t + 0.35) / 0.6) : 1 - smooth(settled * 2),
			// It stands a little over its banks at first, then sinks back under the river's own surface.
			level: 0.03 - 0.5 * smooth(settled) - 0.1 * settled,
			foam: 1 - smooth(settled * 1.15),
			still,
		});
		if (phase !== 'wave' || still) return;
		const shown = (x: number) => x < reach.x1 + 1.5 && x > reach.x0 - 1.5;
		// Torn off the lip and flung ahead.
		often(dt, 300, () => {
			const k = rng.next();
			const what = rng.next();
			if (what < 0.62) {
				wave.lip(k, at);
				if (shown(at.x)) spray.drop(at, v.set(-EBB.speed + rng.range(-2.5, 2.2), rng.range(0.5, 4.2), rng.range(-0.6, 1.4)), rng.range(0.06, 0.17));
			} else if (what < 0.8) {
				wave.lip(k, at);
				if (shown(at.x)) spray.puff(at, v.set(-EBB.speed * 0.6, rng.range(0.6, 2.4), rng.range(-0.4, 0.8)), rng.range(0.2, 0.45), rng.range(0.35, 0.65));
			} else {
				// Boiling along the foot.
				wave.foot(k, at);
				at.y += 0.15;
				if (shown(at.x)) spray.puff(at, v.set(-EBB.speed * 1.15, rng.range(0.4, 1.8), rng.range(-0.3, 1)), rng.range(0.2, 0.5), rng.range(0.3, 0.55));
			}
		});
	}

	return {
		ground,
		foot,
		crest: (z) => wave.height(z),
		get warm() {
			return warming === 0;
		},
		setLevel(to) {
			level = to;
			spray.setShare(share());
		},
		splash,
		drench,
		frame(dt, view) {
			clock += dt;
			if (warming > 0) {
				warming--;
				// Everything at once, a speck at the heir's feet.
				const p = ctx.entities.player?.position;
				group.position.set(p?.x ?? 0, 0.02, p?.z ?? 0);
				group.scale.setScalar(1e-4);
				group.traverse((o) => (o.visible = true));
				glint.animate(0, true);
				for (const o of [...spray.group.children, shoal.mesh] as { count?: number }[]) o.count = 1;
				if (warming > 0) return;
				group.position.set(0, 0, 0);
				group.scale.setScalar(1);
				spray.clear();
				shoal.clear();
				group.visible = false;
			}
			if (!view) {
				if (was) {
					was = null;
					dry(false);
					art.drawDown(null);
					shoal.clear();
					spray.clear();
				}
				group.visible = false;
				return;
			}
			group.visible = true;
			if (view.phase !== was) enter((was = view.phase));
			const { phase, still } = view;
			dry(phase !== 'hush' && phase !== 'settle');
			bed.mesh.visible = bank.group.visible = phase !== 'hush' && phase !== 'settle';
			// The mud comes out from the river's edge as that goes, and is washed back.
			shore.visible = phase !== 'hush';
			shore.scale.z = Math.max(0.01, phase === 'draw' ? smooth(view.k * 1.6) : phase === 'settle' ? 1 - smooth(view.k * 1.4) : 1);
			drawWater(view, dt);
			drawWreck(view, dt);
			drawWave(view, dt);
			if (phase === 'roar') drawRoar(view, dt);
			const down = phase === 'draw' ? view.k ** 0.85 : 1;
			if (phase === 'hush' || phase === 'settle') shoal.mesh.visible = false;
			else {
				shoal.mesh.visible = true;
				if (phase === 'wave') shoal.sweep((x, z) => x > crestAt(view.head, z, reach) - 0.5, v.set(-EBB.speed * 1.1, 0, 0.6), 1.6);
				shoal.update(dt, ground, (x, z) => phase !== 'draw' || surface(x, down) < bed.y(x, z) + 0.05, view.heir, still);
			}
			spray.update(dt, ground);
		},
		stats: () => ({ warm: warming === 0, drops: spray.count, fish: shoal.mesh.count, wave: wave.mesh.visible && group.visible }),
		dispose() {
			art.drawDown(null);
			group.removeFromParent();
			bed.dispose();
			bank.dispose();
			wave.dispose();
			spray.dispose();
			shoal.dispose();
			for (const o of [hulk, shore, chest, glint.group]) o.traverse((m) => m instanceof Mesh && !m.geometry.userData.shared && m.geometry.dispose());
		},
	};
}
