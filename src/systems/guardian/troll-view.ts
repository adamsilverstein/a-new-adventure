import { bridgeIronGeometry } from '@art/loot';
import { WARNING_ORDER } from '@art/strokes';
import { CircleGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, SphereGeometry, Vector3, type Object3D } from 'three';
import { type Side, trollFallAt } from './fall';
import { createMercy, MERCY_MOTION } from './mercy';
import type { EntrancePose } from './entrance';
import type { GuardianView } from './views';
import { landing, LANDING_OPENS, type TrollBrain, type TrollState } from './troll';
import { placeSweepRing } from './sweep-ring';
import { createTrollBody, loadTrollKit, type TrollBody } from './troll-body';

/** The gift as the view shows it this frame (see gift.ts `giftAt`), and where the heir stands. */
export interface TrollOffer {
	/** 0..1: the hand held out. */
	reach: number;
	/** 0..1 through the pass from its hand to the heir, or null while it still holds it. */
	pass: number | null;
	/** The iron is in sight: held, or on its way over. */
	shown: boolean;
	/** The heir's hands, in world space. */
	to: { x: number; y: number; z: number };
}

export interface TrollView extends GuardianView {
	/** Set (or clear) the gift it is handing over; read by the next `animate`. */
	offer(offer: TrollOffer | null): void;
	/** Whether the river kit's troll is on show, or the stand-in. */
	kitBody(): boolean;
}

/**
 * Old Tollan on screen: the river kit's troll (#266) with the readability
 * rules every guardian keeps. A cool outline while it fights, a red pulse
 * before every attack, and every tell is also a pose (club raised for a slam,
 * a stone held up for a lob, the arm wound back for a sweep). A slam or a lob
 * also shows where it lands: a dark shadow ring on the deck and a red ring
 * closing on it. Sitting drops the club and the outline.
 */
const TELL = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.85, side: DoubleSide, depthWrite: false, fog: false });
const SHADOW = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
const ringGeometry = new RingGeometry(0.9, 1, 48);
const discGeometry = new CircleGeometry(1, 32);

const TELL_RED = 0xff2a1a;
const FLASH_WHITE = 0xffffff;

const smooth = (t: number) => t * t * (3 - 2 * t);

/** The bridge iron (the troll's gift): a forged tie bar with a ring at its end, in a warm glow so it reads from the game camera. */
function createIron(): { group: Group; dispose(): void } {
	const group = new Group();
	group.name = 'guardian:troll:gift';
	const iron = new MeshStandardMaterial({ color: 0x565c66, roughness: 0.45, metalness: 0.7, emissive: 0xffc860, emissiveIntensity: 0.35, flatShading: true });
	const glow = new MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.22, depthWrite: false });
	const bar = bridgeIronGeometry();
	const halo = new SphereGeometry(0.36, 12, 8);
	group.add(new Mesh(bar, iron), new Mesh(halo, glow));
	group.visible = false;
	return {
		group,
		dispose() {
			iron.dispose();
			glow.dispose();
			bar.dispose();
			halo.dispose();
		},
	};
}

export function createTrollView(brain: TrollBrain): TrollView {
	const group = new Group();
	group.name = 'guardian:troll';

	const pose = new Group();
	group.add(pose);
	let body: TrollBody & { kitBody: boolean } = createTrollBody();
	pose.add(body.root);
	// Sitting, it wears the gold light every guardian brought low does.
	const mercy = createMercy();
	mercy.dress(body.root);
	group.add(mercy.light);
	let flying: Object3D = body.boulder();
	flying.visible = false;
	group.add(flying);
	let disposed = false;
	let fallen = -1;
	let side: Side = 1;
	// The kit's chunk arrived after this troll was built: change into it, unless it is already falling.
	if (!body.kitBody) {
		void loadTrollKit().then(() => {
			if (disposed || fallen >= 0) return;
			const next = createTrollBody();
			if (!next.kitBody) return void next.dispose();
			flying.removeFromParent();
			body.root.removeFromParent();
			body.dispose();
			body = next;
			pose.add(body.root);
			mercy.dress(body.root);
			flying = body.boulder();
			flying.visible = false;
			group.add(flying);
		});
	}

	const shadow = new Mesh(discGeometry, SHADOW);
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.015;
	shadow.scale.set(1.3, 1.1, 1);
	group.add(shadow);

	// Its own tell ring round its feet, as every enemy has; a sweep's lies where the club lands.
	const ring = new Mesh(ringGeometry, TELL);
	// Over the fight's drawn strokes: a warning is never hidden by an effect.
	ring.renderOrder = WARNING_ORDER;
	ring.rotation.x = -Math.PI / 2;
	ring.position.y = 0.03;
	ring.visible = false;
	group.add(ring);


	// Where a slam or a boulder lands, in deck space: a shadow disc and a closing red ring.
	const target = new Group();
	target.visible = false;
	group.add(target);
	const targetShadow = new Mesh(discGeometry, SHADOW);
	targetShadow.rotation.x = -Math.PI / 2;
	targetShadow.position.y = 0.02;
	target.add(targetShadow);
	const targetRing = new Mesh(ringGeometry, TELL);
	targetRing.renderOrder = WARNING_ORDER;
	targetRing.rotation.x = -Math.PI / 2;
	targetRing.position.y = 0.035;
	target.add(targetRing);

	const iron = createIron();
	group.add(iron.group);
	let offer: TrollOffer | null = null;
	const at = new Vector3();

	let entering: EntrancePose | null = null;
	let clock = 0;
	let flashLeft = 0;

	/** A deck point in this group's frame, which follows the troll's position and facing. */
	function local(wx: number, wz: number): { x: number; z: number } {
		const yaw = Math.atan2(brain.fx, brain.fz);
		const dx = wx - brain.x;
		const dz = wz - brain.z;
		const c = Math.cos(yaw);
		const s = Math.sin(yaw);
		return { x: dx * c - dz * s, z: dx * s + dz * c };
	}

	return {
		group,
		rings: [ring, targetRing],
		offer(o) {
			offer = o;
		},
		kitBody: () => body.kitBody,
		animate(realDt, anyState, tell, speed) {
			const state = entering?.state ?? (anyState as TrollState);
			clock += realDt;
			if (flashLeft > 0) flashLeft -= realDt;

			if (state === 'fallen') fallen = MERCY_MOTION.still ? 60 : Math.max(0, fallen) + realDt;
			body.pose({ realDt, clock, state, tell: entering?.tell ?? tell, speed, reach: offer?.reach ?? 0, ...(fallen < 0 ? {} : { fallen, side }) });

			ring.visible = tell !== null;
			if (tell !== null) {
				ring.position.z = 0;
				ring.scale.setScalar(1.9 + (1 - tell) * 1.6);
				if (state === 'sweep-tell') placeSweepRing(ring, brain.tuning.sweep, tell);
			}
			if (flashLeft > 0) body.tint(FLASH_WHITE, 1);
			else if (tell !== null) body.tint(TELL_RED, 0.25 + 0.35 * Math.abs(Math.sin(tell * tell * 18)));
			else body.tint(0, 0);

			// The landing ring: through a slam or lob wind-up, and under a boulder in the air.
			const lands = landing(brain);
			target.visible = targetRing.visible = lands !== null;
			if (lands) {
				const p = local(lands.x, lands.z);
				target.position.set(p.x, 0, p.z);
				targetShadow.scale.setScalar(lands.r);
				const closing = brain.boulder ? 1 - brain.boulder.t / brain.boulder.flight : (tell ?? 0);
				targetRing.scale.setScalar(lands.r * (1 + (1 - closing) * (LANDING_OPENS - 1)));
			}
			flying.visible = brain.boulder !== null;
			if (brain.boulder) {
				const k = 1 - brain.boulder.t / brain.boulder.flight;
				const from = local(brain.boulder.fromX, brain.boulder.fromZ);
				const to = local(brain.boulder.x, brain.boulder.z);
				flying.position.set(from.x + (to.x - from.x) * k, 3 + Math.sin(k * Math.PI) * 3 - k * 2.6, from.z + (to.z - from.z) * k);
				flying.rotation.set(k * 6, k * 4, 0);
			}

			// Up out of the river and over the rail to its spot.
			if (entering) {
				const { x, y, z } = entering.offset;
				pose.position.set(x, y, z);
				shadow.visible = y < 0.1 && Math.abs(x) < 0.1;
			}
			body.outline(entering ? entering.outline : state !== 'kneel' && state !== 'friendly' && state !== 'fallen');
			mercy.animate(realDt, state === 'kneel', 2.8);

			// The gift: in its open hand, then across to the heir in a low arc.
			iron.group.visible = !!offer?.shown;
			if (offer?.shown) {
				group.updateWorldMatrix(true, true);
				body.hand(at);
				at.y += 0.18;
				let size = 1.3;
				if (offer.pass !== null) {
					const k = smooth(offer.pass);
					at.set(at.x + (offer.to.x - at.x) * k, at.y + (offer.to.y - at.y) * k + Math.sin(k * Math.PI) * 0.7, at.z + (offer.to.z - at.z) * k);
					size = 1.3 - 0.6 * k;
				}
				iron.group.position.copy(group.worldToLocal(at));
				iron.group.rotation.set(0, clock * 2.2, 0.35);
				iron.group.scale.setScalar(size);
			}

			if (state === 'fallen') {
				const { over } = trollFallAt(fallen);
				shadow.position.z = -1.35 * over;
				shadow.scale.set(1.3 - 0.2 * over, 1.1 + 0.25 * over, 1);
			}
		},
		flash() {
			flashLeft = 0.09;
		},
		leanTo(to) {
			side = to;
		},
		enter(p) {
			if (entering && !p) {
				pose.position.set(0, 0, 0);
				shadow.visible = true;
			}
			entering = p;
		},
		dispose() {
			disposed = true;
			mercy.dispose();
			body.dispose();
			iron.dispose();
		},
	};
}
