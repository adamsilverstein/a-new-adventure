import type { HeirGift } from '@core/kingdom';
import { lookFor, materials } from '@art/index';
import { STROKE_ORDER, WARNING_ORDER } from '@art/strokes';
import { Box3, type Color, GreaterDepth, type Mesh, type MeshStandardMaterial, Quaternion, type ShaderMaterial, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { HeirVisual } from './visual';

const DT = 1 / 60;
const still = new Vector3();
const east = new Vector3(1, 0, 0);

function frames(v: HeirVisual, seconds: number, speed = 0, dashing = false, frozen = false): void {
	for (let t = 0; t < seconds; t += DT) v.update(DT, still, east, speed, dashing, frozen);
}

const skinned = (v: HeirVisual) => {
	const found: SkinnedMesh[] = [];
	v.rig.traverse((o) => void (o instanceof SkinnedMesh && !/^heir-(ghost|over)$/.test(o.name) && found.push(o)));
	return found;
};

describe('HeirVisual', () => {
	it('builds the art heir for a look, and rebuilds only when the look changes', () => {
		const v = new HeirVisual();
		expect(v.heir).toBeNull();
		v.setLook(lookFor(5, 1, 'young'));
		const young = v.heir!;
		expect(young.group.name).toBe('heir-young');
		v.setLook(lookFor(5, 1, 'young'));
		expect(v.heir).toBe(young);
		v.setLook(lookFor(5, 2, 'adult'));
		expect(v.heir!.group.name).toBe('heir-adult');
		expect(v.heir!.height).toBeGreaterThan(young.height);
		// The old heir is gone from the scene graph, not hidden.
		expect(skinned(v).filter((m) => !m.name.startsWith('heir-hidden'))).toHaveLength(1);
	});

	it('flashes its own copy of the heir material, not the shared one', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 1, 'adult'));
		const mat = v.heir!.mesh.material as unknown as { emissive: { r: number }; name: string };
		expect(mat).not.toBe(materials.heir);
		expect(mat.name).toBe('art:heir');
		v.onHit();
		frames(v, DT);
		expect(mat.emissive.r).toBeGreaterThan(0.5);
		frames(v, 0.2);
		expect(mat.emissive.r).toBe(0);
	});

	it('idles when still and walks when moving', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		frames(v, 0.2);
		expect(v.clip).toBe('idle');
		frames(v, 0.2, 7);
		expect(v.clip).toBe('walk');
		frames(v, 0.2, 0);
		expect(v.clip).toBe('idle');
	});

	it('plays the dash and the attack on their first frames, then returns to the walk', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		frames(v, 0.2, 7);
		v.onDash({ x: 1, z: 0 });
		frames(v, 2 * DT, 24, true);
		expect(v.clip).toBe('dash');
		v.onDashEnd();
		frames(v, 0.3, 7);
		expect(v.clip).toBe('walk');

		v.onSwing(0, { x: 1, z: 0 }, 1);
		frames(v, 2 * DT, 2);
		expect(v.clip).toBe('attack');
		// Each hit of the combo, and the dash strike, has a pose of its own.
		for (const [combo, clip] of [[1, 'backhand'], [2, 'slam'], [-1, 'thrust']] as const) {
			v.onSwing(combo, { x: 1, z: 0 }, 1);
			frames(v, 2 * DT, 2);
			expect(v.clip).toBe(clip);
		}
		frames(v, 0.5, 0);
		expect(v.clip).toBe('idle');
	});

	it('crossfades when one one-shot interrupts another', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		const { mixer, clips } = v.heir!;
		const dash = mixer.clipAction(clips.dash);
		v.onDash({ x: 1, z: 0 });
		frames(v, 3 * DT, 20, true);
		expect(dash.getEffectiveWeight()).toBe(1);
		v.onSwing(0, { x: 1, z: 0 }, 1);
		frames(v, DT, 2);
		// Still partly in the dash pose on the first frame of the swing, instead of popping to it.
		expect(dash.getEffectiveWeight()).toBeGreaterThan(0);
		expect(dash.getEffectiveWeight()).toBeLessThan(1);
		frames(v, 0.15, 2);
		expect(dash.isRunning()).toBe(false);
		expect(v.clip).toBe('attack');
	});

	it('restarts the same clip without a pop: a second swing of it plays on the second action', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		const { mixer, clips } = v.heir!;
		const first = mixer.clipAction(clips.attack);
		v.onSwing(0, { x: 1, z: 0 }, 1);
		frames(v, 3 * DT);
		v.onSwing(0, { x: 1, z: 0 }, 1);
		frames(v, DT);
		expect(first.getEffectiveWeight()).toBeGreaterThan(0);
		expect(v.played.slice(-2)).toEqual(['attack', 'attack']);
		frames(v, 0.15);
		expect(first.isRunning()).toBe(false);
	});

	it('holds the pose through hit-stop', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		v.onSwing(0, { x: 1, z: 0 }, 1);
		frames(v, 3 * DT);
		const hand = v.heir!.rig.bones['UpperArm.R'];
		const before = hand.quaternion.clone();
		frames(v, 4 * DT, 0, false, true);
		expect(hand.quaternion.toArray()).toEqual(before.toArray());
		expect(v.clip).toBe('attack');
		frames(v, 2 * DT);
		expect(hand.quaternion.angleTo(before)).toBeGreaterThan(1e-3);
	});

	const shown = (v: HeirVisual, name: string) => v.rig.getObjectByName(name)!.visible;

	it('draws a swing in steps, holds it through a hit pause, and is done before the next one can start', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		frames(v, 0.1);
		const swing = v.rig.getObjectByName('heir-swing') as Mesh;
		expect(swing.visible).toBe(false);
		v.onSwing(0, { x: 1, z: 0 }, 1);
		frames(v, DT);
		expect(swing.visible).toBe(true);
		frames(v, 8 * DT, 0, false, true);
		const held = swing.geometry;
		expect(swing.visible).toBe(true);
		frames(v, 2 * DT);
		expect(swing.geometry).not.toBe(held);
		// The combo's shortest recovery.
		frames(v, 0.12);
		expect(swing.visible).toBe(false);
	});

	it('leaves silhouettes of the heir along a dash, each where it fell, then clears them', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		frames(v, 0.1);
		const ghosts = v.rig.getObjectByName('heir-ghosts')!.children as SkinnedMesh[];
		expect(ghosts.every((g) => !g.visible)).toBe(true);
		v.onDash({ x: 1, z: 0 });
		for (let i = 0; i < 9; i++) {
			v.rig.parent?.updateMatrixWorld();
			v.update(DT, new Vector3(i * 0.35, 0, 0), east, 21, true);
		}
		const standing = ghosts.filter((g) => g.visible);
		// The third is still too close behind the heir to show.
		expect(standing.length).toBe(2);
		// Bone 0's world x, held in each silhouette.
		const at = standing.map((g) => g.skeleton.boneMatrices![12]!).sort((a, b) => a - b);
		expect(at[1]! - at[0]!).toBeGreaterThan(0.8);
		expect(shown(v, 'heir-streak')).toBe(true);
		v.onDashEnd();
		frames(v, 0.3, 7);
		expect(ghosts.every((g) => !g.visible)).toBe(true);
		expect(shown(v, 'heir-streak')).toBe(false);
	});

	it('goes straight to the contact pose when the blow it starts brings a hit pause', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		frames(v, 0.1);
		v.onSwing(0, { x: 1, z: 0 }, 1);
		frames(v, DT, 0, false, true);
		expect(v.clip).toBe('attack');
	});

	it('draws the heir over the marks while a blow lands, flash and all, and only then', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		frames(v, 0.5);
		const over = v.rig.getObjectByName('heir-over') as SkinnedMesh;
		expect(over.visible).toBe(false);
		v.drawOver();
		v.onHit();
		frames(v, DT);
		expect(over.visible).toBe(true);
		expect((over.material as MeshStandardMaterial).emissive.r).toBeGreaterThan(0.5);
		// After every stroke, before every red warning.
		expect(over.renderOrder).toBeGreaterThan(STROKE_ORDER);
		expect(over.renderOrder).toBeLessThan(WARNING_ORDER);
		frames(v, 0.5);
		expect(over.visible).toBe(false);
	});

	it('draws the family shield over the marks with the heir who carries it', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		v.setShield({ tier: 2, left: 2 } as HeirGift);
		frames(v, 0.5);
		const over = v.rig.getObjectByName('shield-over')!;
		expect(over.visible).toBe(false);
		v.drawOver();
		frames(v, DT);
		expect(over.visible).toBe(true);
		expect(over.renderOrder).toBe(v.rig.getObjectByName('heir-over')!.renderOrder);
		v.setShield(null);
		expect(v.rig.getObjectByName('shield-over')).toBeUndefined();
	});

	it('draws the shield no sooner than the heir who carries it, so nothing shows through it alone (#610)', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		v.setShield({ tier: 2, left: 2 } as HeirGift);
		const shield = v.rig.getObjectByName('shield-over')!.parent!;
		expect(shield.renderOrder).toBe(v.rig.getObjectByName('heir-over')!.parent!.renderOrder);
		expect(shield.renderOrder).toBeGreaterThan(0.6);
	});

	it('shows its outline through a guardian in front, and leaves the heir and their shield where they are (#819)', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		v.setShield({ tier: 2, left: 2 } as HeirGift);
		const parts = ['heir-hidden', 'heir-hidden-line', 'heir-hidden-edge'].map((name) => v.rig.getObjectByName(name) as SkinnedMesh);
		const opacity = () => parts.map((m) => (m.visible ? ((m.material as ShaderMaterial).uniforms.opacity!.value as number) : 0));
		// Drawn clear at first, so its shader is ready.
		frames(v, DT);
		expect(parts.every((m) => m.visible)).toBe(true);
		expect(opacity()).toEqual([0, 0, 0]);
		frames(v, 0.5);
		expect(parts.some((m) => m.visible)).toBe(false);
		v.behindFigure = true;
		frames(v, DT);
		expect(opacity()[0]).toBeGreaterThan(0.1);
		expect(opacity().slice(1)).toEqual([1, 1]);
		// One line pale and one dark, so it shows on a guardian who is red, brown or white from a blow.
		const light = parts.map((m) => ((m.material as ShaderMaterial).uniforms.colour!.value as Color).getHSL({ h: 0, s: 0, l: 0 }).l);
		expect(light[1]! - light[2]!).toBeGreaterThan(0.6);
		for (const m of parts) {
			expect((m.material as ShaderMaterial).depthFunc).toBe(GreaterDepth);
			// Before the heir, and so before every warning.
			expect(m.renderOrder).toBeLessThan((m.parent as Mesh).renderOrder);
		}
		expect(v.rig.getObjectByName('heir-over')!.visible || v.rig.getObjectByName('shield-over')!.visible).toBe(false);
		// Taken up again by the next heir, and not over a fallen one.
		v.setLook(lookFor(5, 3, 'young'));
		expect(v.rig.getObjectByName('heir-hidden')).not.toBe(parts[0]);
		v.dead = true;
		frames(v, 0.5);
		expect(v.rig.getObjectByName('heir-hidden')!.visible).toBe(false);
	});


	it('staggers when hurt', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		v.onHit();
		frames(v, 2 * DT);
		expect(v.clip).toBe('hurt');
		frames(v, 0.6);
		expect(v.clip).toBe('idle');
	});

	it('stands behind the family shield when it turns a blow, facing it and with no flash', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		v.onBlock({ x: -1, z: 0 });
		frames(v, 2 * DT);
		expect(v.clip, 'no shield to hold up').toBe('hurt');
		frames(v, 0.6);
		v.setShield({ tier: 2, left: 2 } as HeirGift);
		v.onBlock({ x: -1, z: 0 });
		frames(v, DT);
		expect(v.clip).toBe('guard');
		expect(((v.rig.getObjectByName('heir-over') as SkinnedMesh).material as MeshStandardMaterial).emissive.r).toBe(0);
	});

	it('kneels for about a second, then stands', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 1, 'young'));
		v.kneel();
		frames(v, 0.6);
		expect(v.clip).toBe('kneel');
		frames(v, 1.2);
		expect(v.clip).toBe('idle');
	});

	it('holds the kneel while a cinematic asks, then stands', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 1, 'old'));
		v.kneeling = true;
		frames(v, 3);
		expect(v.clip).toBe('kneel');
		expect(v.kneeling).toBe(true);
		v.kneeling = false;
		frames(v, 0.5);
		expect(v.clip).toBe('idle');
		expect(v.kneeling).toBe(false);
	});

	it('rows with no sword or shield in hand, takes the oars again after a blow, and has both back after', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 2, 'adult'));
		const { mesh } = v.heir!;
		const armed = mesh.geometry;
		v.setShield({ tier: 2, left: 2 } as HeirGift);
		const shield = () => v.heir!.rig.bones['LowerArm.L'].children.find((o) => o.getObjectByName('shield-over'))!;
		expect(shield().visible).toBe(true);
		v.rowing = true;
		expect(shield().visible).toBe(false);
		frames(v, 0.2);
		expect(v.clip).toBe('row');
		expect(mesh.geometry).not.toBe(armed);
		v.onHit();
		frames(v, 2 * DT);
		expect(v.clip).toBe('hurt');
		frames(v, 1);
		expect(v.clip).toBe('row');
		// The next blow is turned, and wears the shield down.
		v.onBlock({ x: -1, z: 0 });
		v.setShield({ tier: 2, left: 1 } as HeirGift);
		frames(v, 2 * DT);
		expect(shield().visible).toBe(false);
		v.rowing = false;
		expect(shield().visible).toBe(true);
		expect(mesh.geometry).toBe(armed);
		frames(v, 1);
		expect(v.clip).toBe('idle');
	});

	it('tips over on death and stands up on reset', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 1, 'old'));
		v.dead = true;
		frames(v, 0.5);
		const turn = v.rig.getObjectByName('heir-turn')!;
		expect(turn.rotation.x).toBeGreaterThan(1.4);
		v.reset();
		frames(v, DT);
		expect(turn.rotation.x).toBeLessThan(0.01);
	});

	it('rolls the body upright on screen but keeps the swing arc and streak flat (#208 review)', () => {
		const v = new HeirVisual();
		v.setLook(lookFor(5, 1, 'young'));
		const west = new Vector3(-1, 0, 0);
		// The roll player/ sets at the side of a wide room.
		v.setScreenRoll(0.45);
		for (const facing of [west, east, new Vector3(0, 0, -1)]) {
			for (let t = 0; t < 0.3; t += DT) v.update(DT, still, facing, 0, false);
			v.rig.updateMatrixWorld(true);
			// The arc lies flat at 0.6 m whichever way the heir faces.
			const arc = new Box3().setFromObject(v.rig.getObjectByName('heir-swing')!);
			expect(arc.min.y).toBeCloseTo(0.6, 3);
			expect(arc.max.y).toBeCloseTo(0.6, 3);
			const streak = new Box3().setFromObject(v.rig.getObjectByName('heir-streak')!);
			expect(streak.max.y - streak.min.y).toBeCloseTo(0, 3);
			// The body is rolled about world z: its up axis leans in x, not z.
			const up = new Vector3(0, 1, 0).applyQuaternion(v.rig.getObjectByName('heir-upright')!.children[0]!.getWorldQuaternion(new Quaternion()));
			expect(up.x).toBeCloseTo(-Math.sin(0.45), 3);
			expect(up.z).toBeCloseTo(0, 3);
		}
	});
});
