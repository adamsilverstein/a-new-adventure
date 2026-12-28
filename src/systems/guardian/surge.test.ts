import { riverWave } from '@art/kit/river/ebb/wave';
import { createSpray } from '@art/kit/river/ebb/spray';
import { Rng } from '@core/rng';
import { InstancedMesh, Matrix4, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ROOMS } from '../world/rooms';
import { besideBridge, createSurge, greatSurge, newSurgeTurn, SINKS, SURGE, surgeAt } from './surge';
import { TROLL } from './tuning';

const river = besideBridge(ROOMS['ruined-bridge']!.states.base!.blocks);
/** Half the bridge, its rails included. */
const BRIDGE = 2.8;

function build() {
	const surge = createSurge({ riverWave, createSpray }, new Rng(1), river, -1.6);
	for (let i = 0; i < 3; i++) surge.frame(1 / 60);
	return surge;
}

/** Every point of it now, in the room. */
function points(surge: ReturnType<typeof build>, spray = true): Vector3[] {
	surge.group.updateMatrixWorld(true);
	const out: Vector3[] = [];
	const m = new Matrix4();
	surge.group.traverse((o) => {
		if (o instanceof InstancedMesh) {
			for (let i = 0; spray && i < o.count; i++) {
				o.getMatrixAt(i, m);
				out.push(new Vector3().setFromMatrixPosition(m).applyMatrix4(o.matrixWorld));
			}
		} else if (o instanceof Mesh) {
			const p = o.geometry.getAttribute('position');
			for (let i = 0; i < p.count; i++) out.push(new Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
		}
	});
	return out;
}

describe('the river breaking beside the bridge (#778)', () => {
	it('is over before the club comes loose', () => {
		expect(SURGE.over).toBeLessThan(TROLL.slam.stuck);
		expect(surgeAt(SURGE.over)).toBeNull();
		expect(surgeAt(SURGE.up)!.rise).toBe(1);
	});

	it('is great for the first club and the first at half his health, and low for the others', () => {
		const turn = newSurgeTurn();
		expect([1, 0.9, 0.6, 0.5, 0.4, 0.3].map((share) => greatSurge(turn, share))).toEqual([true, false, false, true, false, false]);
	});

	it('is great once, not twice, when the first club sticks with half his health gone', () => {
		const turn = newSurgeTurn();
		expect([0.4, 0.3].map((share) => greatSurge(turn, share))).toEqual([true, false]);
	});

	it('finds the river on both sides of the bridge', () => {
		expect(river.map((b) => Math.sign(b.x)).sort()).toEqual([-1, 1]);
	});

	for (const great of [true, false]) {
		it(`keeps off the bridge from its first frame to its last, ${great ? 'tall' : 'low'}`, () => {
			const surge = build();
			for (const z of [-6, 0, 5.4, 9]) {
				surge.start(z, great, false);
				let top = -9;
				let nearest = 9;
				for (let t = 0; t < SURGE.over; t += 1 / 60) {
					surge.frame(1 / 60);
					if (!surge.group.visible) break;
					for (const p of points(surge)) {
						nearest = Math.min(nearest, Math.abs(p.x));
						top = Math.max(top, p.y);
					}
				}
				expect(nearest).toBeGreaterThan(BRIDGE - 0.05);
				if (great) expect(top).toBeGreaterThan(2);
				else {
					expect(top).toBeGreaterThan(-0.6);
					expect(top).toBeLessThan(0.6);
				}
			}
			surge.dispose();
		});
	}

	it('sinks back when the opening ends early, a little each frame, and is gone in time (#834)', () => {
		const surge = build();
		surge.start(5.4, true, false);
		for (let t = 0; t < 0.8; t += 1 / 60) surge.frame(1 / 60);
		// The wave alone: spray already in the air comes down by itself.
		const wave = () => Math.max(...points(surge, false).map((p) => p.y));
		expect(wave()).toBeGreaterThan(2);
		let last = wave();
		const from = last;
		let frames = 0;
		for (surge.sink(); surge.group.visible && frames < 60; frames++) {
			surge.sink();
			surge.frame(1 / 60);
			if (!surge.group.visible) break;
			const now = wave();
			expect(now).toBeLessThan(last + 0.02);
			expect(last - now).toBeLessThan((from + 2) * 0.2);
			last = now;
		}
		expect(frames / 60).toBeGreaterThan(SINKS - 0.05);
		expect(frames / 60).toBeLessThan(SINKS + 0.05);
		// The next one starts whole.
		surge.start(5.4, true, false);
		for (let t = 0; t < 0.8; t += 1 / 60) surge.frame(1 / 60);
		expect(wave()).toBeCloseTo(from, 1);
		surge.dispose();
	});

	it('is gone at once when it is stopped, and throws nothing up when it is to be still', () => {
		const surge = build();
		surge.start(5.4, true, false);
		surge.frame(0.4);
		expect(surge.group.visible).toBe(true);
		surge.stop();
		expect(surge.group.visible).toBe(false);
		surge.start(5.4, false, true);
		for (let i = 0; i < 40; i++) surge.frame(1 / 60);
		const thrown = surge.group.children.at(-1)!.children as InstancedMesh[];
		expect(thrown.map((o) => o.count)).toEqual([0, 0]);
		surge.dispose();
	});
});
