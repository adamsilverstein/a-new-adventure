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

export interface ShotView {
	group: Group;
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
	return { group };
}
