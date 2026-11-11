import { AdditiveBlending, BoxGeometry, CylinderGeometry, GreaterDepth, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, type Material } from 'three';
import type { PropDef } from './rooms';

/** Shared across rooms, never disposed: two small materials for every glint in the game. */
const sparkMat = new MeshBasicMaterial({ color: 0xfff1b8, transparent: true, depthWrite: false, blending: AdditiveBlending });
const beamMat = new MeshBasicMaterial({ color: 0xffd36b, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.3 });

/**
 * The lantern moth's pair: drawn only where something stands in front, so a
 * glint behind a wall shows through it and one in plain view isn't doubled.
 */
const sparkBehindMat = sparkMat.clone();
sparkBehindMat.depthFunc = GreaterDepth;
sparkBehindMat.opacity = 0.75;
const beamBehindMat = beamMat.clone();
beamBehindMat.depthFunc = GreaterDepth;

/**
 * The detour prize's glint (QA H2): a turning four-point spark over the chest
 * and a faint shaft of light under it, tall enough to read from the doorway.
 * Shape and motion, not only colour, so it reads colour-safe too.
 * `behindWalls`: the reveal's version, seen only through what hides it.
 */
export function buildGlint(behindWalls = false): { group: Group; animate(t: number, on: boolean): void } {
	const sparkM = behindWalls ? sparkBehindMat : sparkMat;
	const beamM = behindWalls ? beamBehindMat : beamMat;
	const group = new Group();
	group.name = behindWalls ? 'reveal-glint' : 'prize-glint';
	const spark = new Group();
	spark.position.y = 1.55;
	const core = new Mesh(new OctahedronGeometry(0.17), sparkM);
	const ray = (w: number, h: number, rz: number) => {
		const m = new Mesh(new BoxGeometry(w, h, 0.02), sparkM);
		m.rotation.z = rz;
		return m;
	};
	spark.add(core, ray(0.08, 1, 0), ray(0.08, 1, Math.PI / 2), ray(0.05, 0.55, Math.PI / 4), ray(0.05, 0.55, -Math.PI / 4));
	const beam = new Mesh(new CylinderGeometry(0.25, 0.42, 3, 10, 1, true), beamM);
	beam.position.y = 1.5;
	group.add(spark, beam);
	for (const m of [core, beam]) m.userData.noCutaway = true;
	if (behindWalls) {
		// After the walls it shows through, so their depth is already written.
		group.traverse((o) => {
			o.renderOrder = 10;
			o.userData.noCutaway = true;
		});
	}
	return {
		group,
		animate(t, on) {
			group.visible = on;
			if (!on) return;
			// A slow turn with a quick twinkle every couple of seconds.
			const twinkle = Math.max(0, Math.sin(t * 2.6)) ** 6;
			spark.rotation.y = t * 1.2;
			spark.scale.setScalar(0.85 + 0.55 * twinkle);
			spark.position.y = 1.55 + Math.sin(t * 1.7) * 0.06;
		},
	};
}

/** A chest the lantern moth points at. `glinting`: build.ts already gives it a glint (a prize). */
export interface RevealSpot {
	id: string;
	x: number;
	z: number;
	glinting: boolean;
}

/** Hidden chests and prizes in a room state: what `HeirMods.revealRadius` shows through walls. */
export function revealSpots(props: readonly PropDef[]): RevealSpot[] {
	const out: RevealSpot[] = [];
	for (const p of props) {
		const glinting = (p.kind === 'chest' || p.kind === 'hidden-chest') && (p.prize === true || p.glint === true);
		if (p.kind === 'hidden-chest' || glinting) out.push({ id: p.id, x: p.x, z: p.z, glinting });
	}
	return out;
}

/** Whether an unopened spot is close enough to the heir to glint. */
export function inReveal(spot: RevealSpot, heir: { x: number; z: number } | null, radius: number, opened: boolean): boolean {
	return radius > 0 && !opened && heir !== null && Math.hypot(spot.x - heir.x, spot.z - heir.z) <= radius;
}

/**
 * The lantern moth (`HeirMods.revealRadius`): hidden chests and prizes near
 * the heir glint through walls. A hidden chest gets the prize glint too, so it
 * also glints in plain view; a prize already has one from build.ts.
 */
export function createReveal(): {
	group: Group;
	setRoom(spots: readonly RevealSpot[], opened: (id: string) => boolean): void;
	animate(t: number, heir: { x: number; z: number } | null, radius: number): void;
	/** Ids glinting now. */
	lit(): string[];
	dispose(): void;
} {
	const group = new Group();
	group.name = 'reveal';
	let live: { spot: RevealSpot; glints: ReturnType<typeof buildGlint>[]; on: boolean }[] = [];
	let isOpened: (id: string) => boolean = () => false;

	function clear(): void {
		for (const { glints } of live) {
			for (const g of glints) {
				g.group.traverse((o) => {
					if (o instanceof Mesh) o.geometry.dispose();
				});
				group.remove(g.group);
			}
		}
		live = [];
	}

	return {
		group,
		setRoom(spots, opened) {
			clear();
			isOpened = opened;
			for (const spot of spots) {
				const glints = spot.glinting ? [buildGlint(true)] : [buildGlint(), buildGlint(true)];
				for (const g of glints) {
					g.group.position.set(spot.x, 0, spot.z);
					g.group.visible = false;
					group.add(g.group);
				}
				live.push({ spot, glints, on: false });
			}
		},
		animate(t, heir, radius) {
			for (const entry of live) {
				entry.on = inReveal(entry.spot, heir, radius, isOpened(entry.spot.id));
				for (const g of entry.glints) g.animate(t, entry.on);
			}
		},
		lit: () => live.filter((e) => e.on).map((e) => e.spot.id),
		dispose: clear,
	};
}

/** For tests: the materials a reveal glint draws with. */
export const REVEAL_MATERIALS: readonly Material[] = [sparkBehindMat, beamBehindMat];
