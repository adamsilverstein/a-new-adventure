import { beamBehindMat, buildGlint, sparkBehindMat } from '@art/glint';
import { Group, Mesh, type Material } from 'three';
import type { PropDef } from './rooms';

export { buildGlint };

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
