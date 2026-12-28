import { collide, type Arena, type Rect } from './arena';
import { befriendBrain, createBrain, damageTaken, fallBrain, fighting, hitBrain, kneelBrain, opened, stepBrain, type Brain, type BrainAction, type Target } from './brain';
import { hidden } from './hunt';
import { createTroll, hitTroll, provokeTroll, sitTroll, stepTroll, trollDamageTaken, trollFighting, trollOpened, type TrollAction, type TrollBrain } from './troll';
import { REST_SPOT, type GuardianForm } from './tuning';

/**
 * One face over each guardian's brain, so index.ts runs any of them the same
 * way: the stag and fawn (brain.ts) and the bridge troll (troll.ts).
 */
export type Fighter = Brain | TrollBrain;
export type FighterAction = BrainAction | TrollAction;

export function isTroll(b: Fighter): b is TrollBrain {
	return b.form === 'troll';
}

/** A fresh brain for a form. A troll keeps to its arena (the deck) when it has one. */
export function createFighter(form: GuardianForm, x: number, z: number, circleDir: 1 | -1): Fighter {
	return form === 'troll' ? createTroll(x, z) : createBrain(form, x, z, circleDir);
}

export function stepFighter(b: Fighter, dt: number, heir: Target | null, arena: Arena, seen: () => boolean = () => true): FighterAction[] {
	return isTroll(b) ? stepTroll(b, dt, heir, arena) : stepBrain(b, dt, heir, arena, seen);
}

/** How far a heir's body may sink into a guardian's before `keepOffHeir` pushes it off. */
const CONTACT_SLACK = 0.1;
/** How fast `keepOffHeir` eases a body out of the heir: about 0.25 m a step, so a 1.65 m overlap clears in 7 steps rather than popping. */
const PUSH_SPEED = 15;

/**
 * Its body never stays inside the heir's (#518): one that ends a step inside them (a dash through
 * it, a step into them, a sit) eases back to their edge over a few steps, within its arena. Not
 * mid-charge, which runs through the heir to hit them, and not once fallen.
 */
export function keepOffHeir(b: Fighter, heir: Target | null, arena: Arena, dt: number): void {
	if (!heir || b.state === 'charge' || b.state === 'rush' || b.state === 'fallen' || (!isTroll(b) && hidden(b))) return;
	const dx = b.x - heir.x;
	const dz = b.z - heir.z;
	const d = Math.hypot(dx, dz);
	// Short of the full reach: a heir walked up to it (the collider stops them a hair inside) must not shove it.
	const min = heir.r + b.tuning.radius - CONTACT_SLACK;
	if (d >= min) return;
	// Dead centre: back off the way it faces.
	const ux = d > 1e-6 ? dx / d : -b.fx;
	const uz = d > 1e-6 ? dz / d : -b.fz;
	const push = Math.min(min - d, PUSH_SPEED * dt);
	const p = collide(arena, b.x + ux * push, b.z + uz * push, b.tuning.radius);
	b.x = p.x;
	b.z = p.z;
}

/** Damage a hit really does (its guard), then how it reacts. Returns the damage. */
export function guardFighter(b: Fighter, amount: number): number {
	return isTroll(b) ? trollDamageTaken(b, amount) : damageTaken(b, amount);
}

/**
 * A landed hit that didn't bring it low. The stag's poise counts the blow as
 * struck; the troll's counts what got through its hide (`dealt`).
 */
export function hitFighter(b: Fighter, hit: { direction: { x: number; z: number }; knockback: number; amount: number; dealt: number; heavy: boolean }): boolean {
	return isTroll(b) ? hitTroll(b, { ...hit, amount: hit.dealt }) : hitBrain(b, hit);
}

export function kneelFighter(b: Fighter): void {
	if (isTroll(b)) sitTroll(b);
	else kneelBrain(b);
}

export function fallFighter(b: Fighter): void {
	if (isTroll(b)) b.state = 'fallen';
	else fallBrain(b);
}

export function befriendFighter(b: Fighter, rest: { x: number; z: number }): void {
	if (isTroll(b)) {
		b.state = 'friendly';
		b.rest = { ...rest };
		b.kx = b.kz = 0;
	} else befriendBrain(b, rest);
}

export function fighterFighting(b: Fighter): boolean {
	return isTroll(b) ? trollFighting(b) : fighting(b);
}

/** Whether a blow does its full harm now: its guard is down. */
export function fighterOpened(b: Fighter): boolean {
	return isTroll(b) ? trollOpened(b) : opened(b);
}

/** The troll guards its deck until provoked; the stag needs no provoking. */
export function provokeFighter(b: Fighter): void {
	if (isTroll(b)) provokeTroll(b);
}

/** 0..1 through a wind-up, or null when it isn't winding up. */
export function tellProgress(b: Fighter): number | null {
	const telling = b.state === 'charge-tell' || b.state === 'sweep-tell' || b.state === 'lurk-tell' || b.state === 'slam-tell' || b.state === 'lob-tell';
	return telling && b.tellTotal > 0 ? 1 - b.timer / b.tellTotal : null;
}

/**
 * Where a friendly guardian stands aside. The stag goes to the glade's
 * resting spot; the troll steps to the west rail of its deck, by its post.
 */
export function restSpot(form: GuardianForm, spawn: { x: number; z: number }, arena: Rect | undefined, radius: number): { x: number; z: number } {
	if (form !== 'troll') return REST_SPOT;
	if (!arena) return { x: spawn.x, z: spawn.z };
	return { x: arena.x - arena.w / 2 + radius * 0.5, z: spawn.z };
}
