import {
	BackSide,
	CapsuleGeometry,
	CircleGeometry,
	ConeGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	RingGeometry,
	SphereGeometry,
	type BufferGeometry,
} from 'three';
import type { EnemyKind } from './tuning';

/**
 * Greybox enemy visuals. Readability rules from 05-feel-art-audio: cool
 * outline on every enemy, red tell before attacking. The tell is also a
 * closing ring and a squash, so it reads without colour.
 */
const OUTLINE = new MeshBasicMaterial({ color: 0x7fd8ff, side: BackSide });
const TELL = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.8, side: DoubleSide, depthWrite: false });
const SHADOW = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
const SHOT = new MeshStandardMaterial({ color: 0xffb060, emissive: 0xff6a20, emissiveIntensity: 1.2 });
/** A bolt the heir sent back: pale and bigger, so it reads as turned without colour. */
const SHOT_RETURNED = new MeshStandardMaterial({ color: 0xe8f4ff, emissive: 0x9cc8ff, emissiveIntensity: 1.4 });
const ringGeometry = new RingGeometry(0.92, 1, 40);
const shadowGeometry = new CircleGeometry(1, 20);
const shotGeometry = new SphereGeometry(1, 14, 10);

const TELL_RED = 0xff2a1a;
const FLASH_WHITE = 0xffffff;

export interface EnemyView {
	group: Group;
	/** 0..1 through the wind-up, or null when not winding up. */
	setTelegraph(progress: number | null): void;
	/** Brief white flash on a hit. */
	flash(): void;
	/** Real-time animation: flash fade, spawn fade-in, death pop. Returns false once a death pop has finished. */
	animate(realDt: number, spawnProgress: number): boolean;
	die(): void;
	dispose(): void;
}

function outlined(geometry: BufferGeometry, material: MeshStandardMaterial, scale = 1.12): Group {
	const g = new Group();
	const body = new Mesh(geometry, material);
	body.castShadow = true;
	const outline = new Mesh(geometry, OUTLINE);
	outline.scale.setScalar(scale);
	g.add(outline, body);
	return g;
}

export function createEnemyView(kind: EnemyKind, radius: number, tellRadius: number): EnemyView {
	const group = new Group();
	group.name = `enemy:${kind}`;
	const body = new MeshStandardMaterial({ color: kind === 'caster' ? 0x3f4a7e : kind === 'rusher' ? 0x4b4f6b : 0x6f7390, roughness: 0.7 });
	const pose = new Group();
	group.add(pose);
	const geometries: BufferGeometry[] = [];
	const track = <T extends BufferGeometry>(g: T): T => (geometries.push(g), g);

	if (kind === 'caster') {
		const robe = outlined(track(new ConeGeometry(radius, 1.4, 12)), body);
		robe.position.y = 0.7;
		const head = outlined(track(new SphereGeometry(0.22, 12, 8)), body);
		head.position.y = 1.5;
		pose.add(robe, head);
	} else {
		const scale = kind === 'weak-rusher' ? 0.85 : 1;
		const torso = outlined(track(new CapsuleGeometry(radius * 0.8, 0.5 * scale, 4, 10)), body);
		torso.position.y = 0.65 * scale;
		// Horn pointing along +z so facing reads from above.
		const horn = outlined(track(new ConeGeometry(0.14, 0.45, 8)), body);
		horn.rotation.x = Math.PI / 2;
		horn.position.set(0, 0.8 * scale, radius * 0.85);
		pose.add(torso, horn);
	}

	// Caster's charging orb, held out in front.
	const orb = new Mesh(shotGeometry, SHOT);
	orb.visible = kind === 'caster';
	orb.scale.setScalar(0.12);
	orb.position.set(0, 1.1, radius + 0.25);
	pose.add(orb);

	const shadow = new Mesh(shadowGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.015;
	shadow.scale.setScalar(radius * 1.1);
	group.add(shadow);

	const ring = new Mesh(ringGeometry, TELL);
	ring.rotation.x = -Math.PI / 2;
	ring.position.y = 0.03;
	ring.visible = false;
	group.add(ring);

	let flashLeft = 0;
	let telegraph: number | null = null;
	let dying = -1;

	const applyEmissive = () => {
		if (flashLeft > 0) {
			body.emissive.setHex(FLASH_WHITE);
			body.emissiveIntensity = 1;
		} else if (telegraph !== null) {
			// Pulses faster as the attack nears.
			body.emissive.setHex(TELL_RED);
			body.emissiveIntensity = 0.5 + 0.5 * Math.abs(Math.sin(telegraph * telegraph * 18));
		} else {
			body.emissive.setHex(0x000000);
			body.emissiveIntensity = 1;
		}
	};

	return {
		group,
		setTelegraph(progress) {
			telegraph = progress;
			ring.visible = progress !== null;
			if (progress === null) {
				pose.scale.set(1, 1, 1);
				if (kind === 'caster') orb.scale.setScalar(0.12);
				return;
			}
			// Closing ring: starts wide, lands on the body when the attack fires.
			const r = tellRadius + (1 - progress) * 1.2;
			ring.scale.setScalar(r);
			if (kind === 'caster') orb.scale.setScalar(0.12 + 0.18 * progress);
			else pose.scale.set(1 + 0.15 * progress, 1 - 0.2 * progress, 1 + 0.15 * progress);
		},
		flash() {
			flashLeft = 0.09;
		},
		animate(realDt, spawnProgress) {
			if (flashLeft > 0) flashLeft -= realDt;
			applyEmissive();
			if (dying >= 0) {
				dying += realDt;
				const t = dying / 0.18;
				group.scale.setScalar(t < 0.35 ? 1 + t * 0.6 : Math.max(0, 1.2 * (1 - (t - 0.35) / 0.65)));
				return t < 1;
			}
			const s = Math.min(1, spawnProgress);
			group.scale.setScalar(0.3 + 0.7 * s);
			return true;
		},
		die() {
			dying = 0;
			ring.visible = false;
			flashLeft = 0.09;
		},
		dispose() {
			body.dispose();
			for (const g of geometries) g.dispose();
		},
	};
}

const critterBody = new SphereGeometry(1, 12, 8);
const stingerGeometry = new ConeGeometry(0.07, 0.22, 6);
const wingGeometry = new CircleGeometry(1, 10);
const WING = new MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false });
/** Hover height of a critter's body centre. */
const CRITTER_Y = 0.75;

/**
 * A swarm critter (#57): a round body, a stinger along +z and two blurred
 * wings, hovering over its own shadow. Same cool outline as every enemy. The
 * tell is the group bunching, plus a buzz (jitter and faster wings) and the
 * red pulse, so it reads without colour.
 */
export function createCritterView(radius: number, phase = 0): EnemyView {
	const group = new Group();
	group.name = 'enemy:swarm';
	const body = new MeshStandardMaterial({ color: 0x5b4a3a, roughness: 0.6 });
	const pose = new Group();
	pose.position.y = CRITTER_Y;
	group.add(pose);
	const shell = outlined(critterBody, body, 1.18);
	shell.scale.set(radius, radius * 0.8, radius * 1.1);
	const stinger = outlined(stingerGeometry, body, 1.3);
	stinger.rotation.x = Math.PI / 2;
	stinger.position.z = radius * 1.15;
	const wings = [-1, 1].map((side) => {
		const pivot = new Group();
		pivot.position.set(side * radius * 0.4, radius * 0.6, -radius * 0.1);
		const wing = new Mesh(wingGeometry, WING);
		wing.scale.set(radius * 0.9, radius * 0.45, 1);
		wing.position.x = side * radius * 0.9;
		wing.rotation.x = -Math.PI / 2;
		pivot.add(wing);
		return { pivot, side };
	});
	pose.add(shell, stinger, ...wings.map((w) => w.pivot));

	const shadow = new Mesh(shadowGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.015;
	shadow.scale.setScalar(radius * 0.9);
	group.add(shadow);

	let flashLeft = 0;
	let telegraph: number | null = null;
	let dying = -1;
	/** Offset per critter so a swarm's wings don't beat in lockstep. */
	let clock = phase;

	return {
		group,
		setTelegraph(progress) {
			telegraph = progress;
		},
		flash() {
			flashLeft = 0.09;
		},
		animate(realDt, spawnProgress) {
			clock += realDt;
			if (flashLeft > 0) flashLeft -= realDt;
			if (flashLeft > 0) {
				body.emissive.setHex(FLASH_WHITE);
				body.emissiveIntensity = 1;
			} else if (telegraph !== null) {
				body.emissive.setHex(TELL_RED);
				body.emissiveIntensity = 0.5 + 0.5 * Math.abs(Math.sin(telegraph * telegraph * 22));
			} else {
				body.emissive.setHex(0x000000);
				body.emissiveIntensity = 1;
			}
			// Wings blur faster and the body shivers while buzzing before a nip.
			const buzz = telegraph !== null;
			const flap = Math.sin(clock * (buzz ? 70 : 38)) * 0.7;
			for (const w of wings) w.pivot.rotation.z = w.side * flap;
			const jitter = buzz ? 0.05 + 0.05 * (telegraph ?? 0) : 0;
			pose.position.set(
				jitter * Math.sin(clock * 91),
				CRITTER_Y + 0.08 * Math.sin(clock * 5) + jitter * Math.sin(clock * 77),
				jitter * Math.cos(clock * 83),
			);
			if (dying >= 0) {
				dying += realDt;
				const t = dying / 0.14;
				group.scale.setScalar(t < 0.35 ? 1 + t * 0.9 : Math.max(0, 1.3 * (1 - (t - 0.35) / 0.65)));
				return t < 1;
			}
			group.scale.setScalar(0.3 + 0.7 * Math.min(1, spawnProgress));
			return true;
		},
		die() {
			dying = 0;
			flashLeft = 0.09;
		},
		dispose() {
			body.dispose();
		},
	};
}

/** The swarm's group tell on the ground: a ring closing on the bunch. */
export interface SwarmTellView {
	group: Group;
	/** 0..1 through the tell at (x, z), or null when not telling. */
	set(progress: number | null, x: number, z: number): void;
}

export function createSwarmTellView(): SwarmTellView {
	const group = new Group();
	group.name = 'enemy:swarm-tell';
	const ring = new Mesh(ringGeometry, TELL);
	ring.rotation.x = -Math.PI / 2;
	ring.position.y = 0.03;
	group.add(ring);
	group.visible = false;
	return {
		group,
		set(progress, x, z) {
			group.visible = progress !== null;
			if (progress === null) return;
			group.position.set(x, 0, z);
			ring.scale.setScalar(1.3 + (1 - progress) * 1.4);
		},
	};
}

export interface ShotView {
	group: Group;
	/** Switch to the returned look. */
	setDeflected(): void;
}

export function createShotView(radius: number): ShotView {
	const group = new Group();
	group.name = 'enemy:projectile';
	const ball = new Mesh(shotGeometry, SHOT);
	ball.scale.setScalar(radius);
	ball.position.y = 1;
	const shadow = new Mesh(shadowGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.02;
	shadow.scale.setScalar(radius);
	group.add(ball, shadow);
	return {
		group,
		setDeflected() {
			ball.material = SHOT_RETURNED;
			ball.scale.setScalar(radius * 1.35);
		},
	};
}
