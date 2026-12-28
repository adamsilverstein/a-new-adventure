import { DEFAULT_BINDINGS } from '@core/input/bindings';
import { describe, expect, it } from 'vitest';
import { wantsClubHint, actionCap, besideKeepingMore, capId, leanedOn, lineRoundCap, bindingGlyph, bubbleBeside, bubblePlacement, bubbleSide, bubbleSideY, CARD_HITCH_SECONDS, clearAbove, clearBelow, cardFrameSeconds, cooldownLeft, formatHearts, headRoom, headSpot, heartCaps, heartFills, healthShare, keyboardGlyph, nearestInteractable, parleyEnded, pouchState, prettifyId, promptCost, showsSoundHint, sealStands, stackLabel, wantsDeflectHint, bubbleOverCap, bubbleSideClearOfCap, capBeside, capOffHeir, steadyCap, CARD_FITS, cardFits, slideClear, teachesCast, LETTER_RETURN_SECONDS, placeFightLine, placeLetter, type FightLinePlace, type LetterPlace, showsPrompt, THIN_HOLD_SECONDS, thinLeft } from './model';

describe('wantsClubHint', () => {
	it('is once a life, for an heir who has yet to strike Old Tollan while he lies open (#748)', () => {
		expect(wantsClubHint({ shown: 0 }, 2)).toBe(true);
		expect(wantsClubHint({ shown: 1, generation: 2 }, 2)).toBe(false);
		expect(wantsClubHint({ shown: 0, struck: 2 }, 2)).toBe(false);
		expect(wantsClubHint({ shown: 4, generation: 2, struck: 2 }, 3)).toBe(true);
	});
});

describe('leanedOn', () => {
	const bramble = (id: string, x: number, z: number) => ({ id, radius: 0.5, position: () => ({ x, z }) });
	// Ember hollow's north way out, and where its two brambles stop an heir.
	const gate = [bramble('gate-bramble-1', -0.5, -6.3), bramble('gate-bramble-2', 0.5, -6.3)];
	const stopped = { x: 0.1, z: -5.58 };

	it('is the nearest bramble in touch, whether the heir pushes at it or stands still', () => {
		expect(leanedOn(gate, stopped, { x: 0, y: -1 })?.id).toBe('gate-bramble-2');
		expect(leanedOn(gate, stopped, { x: 0, y: 0 })?.id).toBe('gate-bramble-2');
	});

	it('stays with one of two hedges as near while the heir pushes between them, until the other is clearly nearer (#741)', () => {
		const seen = new Set<string>();
		let was = null as (typeof gate)[number] | null;
		// Pressed between the two, the ground pushes the heir a hair to either side by turns.
		for (let i = 0; i < 40; i++) {
			was = leanedOn(gate, { x: i % 2 ? 0.02 : -0.02, z: -5.58 }, { x: 0, y: -1 }, was);
			seen.add(was!.id);
		}
		expect(seen.size).toBe(1);
		expect(leanedOn(gate, { x: 0.6, z: -5.58 }, { x: 0, y: -1 }, gate[0]!)?.id).toBe('gate-bramble-2');
		expect(leanedOn(gate, { x: 0, z: -4.9 }, { x: 0, y: -1 }, gate[0]!)).toBeNull();
	});

	it('is none for an heir who walks away or along, or stands a step off', () => {
		expect(leanedOn(gate, stopped, { x: 0, y: 1 })).toBeNull();
		expect(leanedOn([bramble('hedge', 0, -6.3)], { x: 0, z: -5.5 }, { x: 1, y: 0 })).toBeNull();
		expect(leanedOn(gate, { x: 0, z: -4.9 }, { x: 0, y: -1 })).toBeNull();
	});
});

describe('capOffHeir (#665)', () => {
	const screen = { width: 844, height: 390 };
	const cap = { left: 400, right: 480, top: 150, bottom: 180 };
	const heir = { left: 425, right: 455, top: 160, bottom: 230 };
	const at = (spot: { x: number; y: number } | null) => spot && { left: spot.x - 40, right: spot.x + 40, top: spot.y - 30, bottom: spot.y };

	it('leaves a cap that is off the heir where it hangs', () => {
		expect(capOffHeir({ ...cap, top: 100, bottom: 130 }, heir, [], screen, 4, 8)).toBeNull();
	});

	it('hangs over the head of an heir it was on', () => {
		expect(at(capOffHeir(cap, heir, [], screen, 4, 8))).toEqual({ left: 400, right: 480, top: 126, bottom: 156 });
	});

	it('goes beside them at the top of the screen or under the hearts, and under their feet between two walls', () => {
		const high = { ...heir, top: 10, bottom: 80 };
		const spot = at(capOffHeir({ ...cap, top: 20, bottom: 50 }, high, [], screen, 4, 8))!;
		expect(spot.left).toBe(high.right + 4);
		const hearts = { left: 380, right: 500, top: 100, bottom: 158 };
		expect(at(capOffHeir(cap, heir, [hearts], screen, 4, 8))!.top).toBeGreaterThanOrEqual(hearts.bottom);
		const walls = [hearts, { left: 0, right: 424, top: 100, bottom: 232 }, { left: 456, right: 844, top: 100, bottom: 232 }];
		expect(at(capOffHeir(cap, heir, walls, screen, 4, 8))!.top).toBe(heir.bottom + 4);
	});
});

describe('steadyCap (#741)', () => {
	const screen = { width: 1280, height: 720 };
	const STEP = 5;
	const cap = { left: 600, right: 630, top: 300, bottom: 330 };
	const heirAt = (x: number, y: number) => ({ left: x - 15, right: x + 15, top: y - 70, bottom: y });
	type Way = [number, number][];
	/** Walks the heir's feet along `way`, `pace` px a frame, then lets the cap settle: its longest hop, whether it was ever on the heir or `avoid`, and where it ends. */
	function walk(way: Way, avoid: { left: number; right: number; top: number; bottom: number }[] = [], pace = 5) {
		let at: { x: number; y: number } | null = null;
		const out = { hop: 0, on: 0, end: { x: 0, y: 0 } };
		const step = (x: number, y: number) => {
			const next = steadyCap(at, cap, heirAt(x, y), avoid, screen, 4, 8, STEP);
			if (at) out.hop = Math.max(out.hop, Math.hypot(next.x - at.x, next.y - at.y));
			const box = { left: next.x - 15, right: next.x + 15, top: next.y - 30, bottom: next.y };
			if ([heirAt(x, y), ...avoid].some((r) => box.left < r.right && r.left < box.right && box.top < r.bottom && r.top < box.bottom)) out.on++;
			at = next;
			out.end = next;
		};
		way.slice(1).forEach(([x, y], i) => {
			const [fromX, fromY] = way[i]!;
			const frames = Math.ceil(Math.hypot(x - fromX, y - fromY) / pace);
			for (let f = 0; f <= frames; f++) step(fromX + ((x - fromX) * f) / frames, fromY + ((y - fromY) * f) / frames);
		});
		for (let f = 0; f < 120; f++) step(...way.at(-1)!);
		return out;
	}

	it('never hops or sits on an heir who walks by, and is back over its target after', () => {
		for (const y of [310, 335, 350, 365, 380, 395]) {
			for (const way of [[[450, y], [800, y]], [[800, y], [450, y]], [[500, y - 90], [730, y + 90]], [[615, y - 200], [615, y + 200]], [[615, y + 200], [615, y - 200]]] as Way[]) {
				const out = walk(way);
				expect(out.hop, `${way}`).toBeLessThanOrEqual(STEP + 5);
				expect(out.on, `${way}`).toBe(0);
				expect(out.end, `${way}`).toEqual({ x: 615, y: 330 });
			}
		}
	});

	it('jumps back once, with no slide, for reduced motion', () => {
		let at = steadyCap(null, cap, heirAt(450, 350), [], screen, 4, 8, Infinity);
		let jumps = 0;
		for (let x = 450; x <= 800; x += 5) {
			const next = steadyCap(at, cap, heirAt(x, 350), [], screen, 4, 8, Infinity);
			if (Math.hypot(next.x - at.x, next.y - at.y) > 10) jumps++;
			at = next;
		}
		expect(at).toEqual({ x: 615, y: 330 });
		expect(jumps).toBe(1);
	});

	it('stays put while the heir stands there', () => {
		const heir = heirAt(615, 350);
		const first = steadyCap(null, cap, heir, [], screen, 4, 8, STEP);
		expect(steadyCap(first, cap, heir, [], screen, 4, 8, STEP)).toEqual(first);
	});

	it('makes way over an heir who would pin it to the edge of the screen', () => {
		const narrow = { width: 660, height: 720 };
		for (const y of [350, 365, 380]) {
			let at = steadyCap(null, cap, heirAt(400, y), [], narrow, 4, 8, STEP);
			for (let x = 400; x < 640; x += 6) {
				const next = steadyCap(at, cap, heirAt(x, y), [], narrow, 4, 8, STEP);
				expect(Math.hypot(next.x - at.x, next.y - at.y), `${x},${y}`).toBeLessThanOrEqual(10);
				at = next;
			}
		}
	});

	it('makes way beside an heir who walks up to a door at the top of the screen', () => {
		const door = { ...cap, top: 14, bottom: 44 };
		let at = steadyCap(null, door, heirAt(610, 220), [], screen, 4, 8, STEP);
		for (let y = 220; y > 80; y -= 3) {
			const next = steadyCap(at, door, heirAt(610, y), [], screen, 4, 8, STEP);
			expect(Math.hypot(next.x - at.x, next.y - at.y), `${y}`).toBeLessThanOrEqual(10);
			at = next;
		}
		expect(at.x).not.toBe(615);
	});

	it('slides past the corner of a name it was beside', () => {
		const name = { left: 560, right: 670, top: 268, bottom: 296 };
		let at = { x: 700, y: 305 };
		for (let i = 0; i < 40; i++) {
			const next = steadyCap(at, cap, heirAt(300, 350), [name], screen, 4, 8, STEP);
			expect(Math.hypot(next.x - at.x, next.y - at.y)).toBeLessThanOrEqual(STEP + 0.01);
			at = next;
		}
		expect(at).toEqual({ x: 615, y: 330 });
	});

	it('is only nudged when the scrolling room carries it into a name', () => {
		const name = { left: 560, right: 670, top: 268, bottom: 302 };
		const next = steadyCap({ x: 615, y: 330 }, { ...cap, left: 680, right: 710, top: 270, bottom: 300 }, heirAt(300, 350), [name], screen, 4, 8, STEP);
		expect(Math.hypot(next.x - 615, next.y - 330)).toBeLessThan(8);
	});

	it('goes round the side the minimap leaves free, and never over it', () => {
		const map = { left: 560, right: 720, top: 200, bottom: 262 };
		for (const way of [[[450, 350], [800, 350]], [[800, 350], [450, 350]]] as Way[]) {
			const out = walk(way, [map]);
			expect(out.on).toBe(0);
			expect(out.hop).toBeLessThanOrEqual(STEP + 5);
			expect(out.end).toEqual({ x: 615, y: 330 });
		}
	});
});

describe('showsPrompt (#703)', () => {
	const chest = { fight: false, touch: false, labelled: false, inReach: 1 };

	it('is up for a key or a pad, and on touch only with words or a choice', () => {
		expect(showsPrompt(chest)).toBe(true);
		expect(showsPrompt({ ...chest, touch: true })).toBe(false);
		expect(showsPrompt({ ...chest, touch: true, labelled: true })).toBe(true);
		expect(showsPrompt({ ...chest, touch: true, inReach: 2 })).toBe(true);
	});

	it('is never up in a fight', () => {
		for (const touch of [true, false]) expect(showsPrompt({ fight: true, touch, labelled: true, inReach: 2 })).toBe(false);
	});
});

describe('cardFits', () => {
	it('is parts that are whole on screen and off each other, in any order', () => {
		const line = { top: 60, bottom: 100 };
		expect(cardFits([line, { top: 0, bottom: 60 }, { top: 110, bottom: 320 }], 0, 320)).toBe(true);
		expect(cardFits([line, { top: 0, bottom: 61 }], 0, 320)).toBe(false);
		expect(cardFits([line, { top: -2, bottom: 50 }], 0, 320)).toBe(false);
		expect(cardFits([line, { top: 110, bottom: 322 }], 0, 320)).toBe(false);
	});

	it('keeps to the padding, give or take a pixel of rounding', () => {
		const parts = [{ top: 6, bottom: 60 }, { top: 60, bottom: 305 }];
		expect(cardFits(parts, 6.4, 304)).toBe(true);
		expect(cardFits(parts, 6.4, 303)).toBe(false);
		expect(cardFits(parts, 8, 304)).toBe(false);
	});

	it('gives up space, then the river mark, then the painted side', () => {
		expect(CARD_FITS.map((f) => [f.room, f.turn].join())).toEqual([',full', 'tight,full', 'tight,name', 'tight,heard', 'wide,heard']);
	});
});

describe('heartFills', () => {
	it('draws whole, half and empty hearts', () => {
		expect(heartFills(3, 3)).toEqual([1, 1, 1]);
		expect(heartFills(2.5, 3)).toEqual([1, 1, 0.5]);
		expect(heartFills(0.5, 3)).toEqual([0.5, 0, 0]);
		expect(heartFills(0, 3)).toEqual([0, 0, 0]);
	});

	it('rounds to quarters and clamps', () => {
		expect(heartFills(1.26, 2)).toEqual([1, 0.25]);
		expect(heartFills(-1, 2)).toEqual([0, 0]);
		expect(heartFills(5, 3)).toEqual([1, 1, 1]);
		expect(heartFills(1, 3.5)).toEqual([1, 0, 0, 0]);
	});

	it('formats without trailing zeros', () => {
		expect(formatHearts(2.5)).toBe('2.5');
		expect(formatHearts(3)).toBe('3');
		expect(formatHearts(1.24)).toBe('1.25');
	});
});

describe('pouchState', () => {
	it('grows with coins', () => {
		expect(pouchState(0, 3).tier).toBe(0);
		expect(pouchState(4, 3).tier).toBe(1);
		expect(pouchState(12, 3).tier).toBe(2);
		expect(pouchState(35, 3).tier).toBe(3);
		expect(pouchState(80, 3).tier).toBe(4);
	});

	it('is at risk when fat, or carrying anything on a dying heir', () => {
		expect(pouchState(12, 3).atRisk).toBe(false);
		expect(pouchState(35, 3).atRisk).toBe(true);
		expect(pouchState(4, 1).atRisk).toBe(true);
		expect(pouchState(0, 0.5).atRisk).toBe(false);
	});
});

describe('prettifyId', () => {
	it('turns ids into readable names', () => {
		expect(prettifyId('grandmothers-boots')).toBe('Grandmothers boots');
		expect(prettifyId('iron_ring')).toBe('Iron ring');
	});
});

describe('nearestInteractable', () => {
	const spot = (id: string, x: number, z: number, radius = 1.5, on = true) => ({ id, position: () => ({ x, y: 0, z }), radius, enabled: () => on });

	it('picks the nearest enabled spot in range, like player/', () => {
		const items = [spot('far', 5, 0), spot('near', 1, 0), spot('nearer-off', 0.5, 0, 1.5, false), spot('mid', 1.2, 0)];
		expect(nearestInteractable(items, { x: 0, z: 0 })?.id).toBe('near');
		expect(nearestInteractable(items, { x: 10, z: 10 })).toBeNull();
	});
});

describe('glyphs', () => {
	it('shows the key, skipping mouse buttons on keyboard', () => {
		expect(keyboardGlyph(['KeyE', 'KeyK'])).toBe('E');
		expect(keyboardGlyph(['Mouse1', 'Enter'])).toBe('Enter');
		expect(keyboardGlyph(['Mouse1'])).toBe('M1');
		expect(bindingGlyph(3)).toBe('Y');
		expect(bindingGlyph('ShiftLeft')).toBe('Shift');
	});
});

describe('M2 HUD maths', () => {
	it('draws a part container for fractional max hearts', () => {
		expect(heartCaps(3)).toEqual([1, 1, 1]);
		expect(heartCaps(3.8)).toEqual([1, 1, 1, 0.75]);
		expect(heartCaps(3.5)).toEqual([1, 1, 1, 0.5]);
		expect(heartCaps(3.1)).toEqual([1, 1, 1]);
		expect(heartFills(3.8, 3.8)).toHaveLength(heartCaps(3.8).length);
	});

	it('runs a cooldown from full to empty', () => {
		expect(cooldownLeft(10, 11.2, 1.2)).toBeCloseTo(1);
		expect(cooldownLeft(10.6, 11.2, 1.2)).toBeCloseTo(0.5);
		expect(cooldownLeft(11.2, 11.2, 1.2)).toBe(0);
		expect(cooldownLeft(12, 11.2, 1.2)).toBe(0);
		expect(cooldownLeft(1, 2, 0)).toBe(0);
	});

	it('adds the stack count from the second copy', () => {
		expect(stackLabel('Fleet feather', undefined)).toBe('Fleet feather');
		expect(stackLabel('Fleet feather', 1)).toBe('Fleet feather');
		expect(stackLabel('Fleet feather', 2)).toBe('Fleet feather x2');
	});

	it('clamps guardian health to a share', () => {
		expect(healthShare(2, 10)).toBeCloseTo(0.2);
		expect(healthShare(-1, 10)).toBe(0);
		expect(healthShare(5, 0)).toBe(0);
	});

	it('places bubbles on screen and hides them behind the camera', () => {
		expect(bubblePlacement({ x: 0, y: 0, z: 0.5 }, 800, 600, 20)).toEqual({ x: 400, y: 300, visible: true });
		expect(bubblePlacement({ x: 2, y: 2, z: 0.5 }, 800, 600, 20)).toEqual({ x: 780, y: 40, visible: true });
		expect(bubblePlacement({ x: 0, y: 0, z: 1.5 }, 800, 600, 20).visible).toBe(false);
	});
});

describe('bubbleSide', () => {
	const screen = { width: 1280, height: 720 };
	// Old Tollan at the toll post (#339): anchor and feet in px, the guardian bar's foot at 65.
	const head = { x: 640, y: 112 };
	const feet = { x: 640, y: 245 };

	it('stays above when, held under the top HUD, it still clears the head', () => {
		expect(bubbleSide(head, feet, { width: 316, height: 73 }, 11, 11, screen, 33, 24, 16)).toEqual({ side: 'above' });
	});

	it('goes beside the speaker when held under the top HUD it would cover them, narrowed to fit', () => {
		// 200% text: a 633 by 148 bubble pushed down to 65 would reach 213, over the troll.
		const spot = bubbleSide(head, feet, { width: 633, height: 148 }, 22, 22, screen, 65, 24, 32);
		expect(spot.side).toBe('right');
		if (spot.side === 'above') return;
		expect(spot.x).toBeGreaterThan(head.x);
		expect(spot.x + spot.width).toBeLessThanOrEqual(screen.width - 24);
	});

	it('takes the left only when it has more room and the right cannot take the bubble whole', () => {
		const near = bubbleSide({ x: 1000, y: 112 }, { x: 1000, y: 245 }, { width: 633, height: 148 }, 22, 22, screen, 65, 24, 32);
		expect(near.side).toBe('left');
		if (near.side === 'above') return;
		expect(near.x).toBeLessThan(1000);
		expect(near.x - near.width).toBeGreaterThanOrEqual(24);
		// A small bubble that fits on the right stays there, though the left has more room.
		expect(bubbleSide({ x: 850, y: 112 }, { x: 850, y: 245 }, { width: 200, height: 148 }, 22, 22, screen, 65, 24, 32).side).toBe('right');
	});

	it('stays above when neither side has room for a readable bubble', () => {
		expect(bubbleSide({ x: 200, y: 112 }, { x: 200, y: 245 }, { width: 633, height: 148 }, 22, 22, { width: 400, height: 720 }, 65, 24, 32)).toEqual({ side: 'above' });
	});

	it('keeps the side it had while that side has room, so a panning camera does not flip it', () => {
		// With the troll a little right of centre the left has more room, but a bubble already on the right stays there.
		const off = { x: 700, y: 112 };
		const offFeet = { x: 700, y: 245 };
		expect(bubbleSide(off, offFeet, { width: 633, height: 148 }, 22, 22, screen, 65, 24, 32).side).toBe('left');
		expect(bubbleSide(off, offFeet, { width: 633, height: 148 }, 22, 22, screen, 65, 24, 32, 'right').side).toBe('right');
		// It goes back above only with an em to spare: here the foot clears the head by less than that.
		const bubble = { width: 316, height: 73 };
		expect(bubbleSide(head, feet, bubble, 11, 11, screen, 57, 24, 16).side).toBe('above');
		expect(bubbleSide(head, feet, bubble, 11, 11, screen, 57, 24, 16, 'right').side).toBe('right');
	});

	it('lifts a bubble over the key cap by the cap\'s own box', () => {
		// The troll aside, seen from mid-deck: his cap sits 40 px over where the bubble would rest.
		const cap = { left: 523, top: 162, right: 566, bottom: 198 };
		expect(bubbleOverCap(218, 392, 708, 73, cap, 0, 11, 16)).toEqual({ gap: 218 - 162 + 11, floor: 162 - 1.6 });
		// No cap, a cap to one side, or one well under its tail: the usual gap.
		expect(bubbleOverCap(218, 392, 708, 73, null, 0, 11, 16)).toEqual({ gap: 11 });
		expect(bubbleOverCap(218, 392, 708, 73, { ...cap, left: 720, right: 763 }, 0, 11, 16)).toEqual({ gap: 11 });
		expect(bubbleOverCap(218, 392, 708, 73, { ...cap, top: 230, bottom: 266 }, 0, 11, 16)).toEqual({ gap: 11 });
	});

	it('sends a bubble beside its speaker when the top HUD holds it down onto the key cap', () => {
		// The cap is pinned at the top of the screen: nothing fits over it.
		const cap = { left: 537, top: 8, right: 581, bottom: 44 };
		const bubble = { width: 316, height: 73 };
		const over = bubbleOverCap(48, 405, 721, 73, cap, 0, 11, 16);
		expect(over.floor).toBeCloseTo(6.4);
		expect(bubbleSide({ x: 563, y: 48 }, { x: 563, y: 245 }, bubble, over.gap, 11, screen, 0, 24, 16, 'above', over.floor).side).toBe('right');
		// Held with its foot at 73: above while that clears the cap, and one beside comes back only with half an em to spare.
		expect(bubbleSide(head, feet, bubble, 61, 11, screen, 0, 24, 16, 'above', 75).side).toBe('above');
		expect(bubbleSide(head, feet, bubble, 61, 11, screen, 0, 24, 16, 'above', 70).side).toBe('right');
		expect(bubbleSide(head, feet, bubble, 61, 11, screen, 0, 24, 16, 'right', 82).side).toBe('above');
		expect(bubbleSide(head, feet, bubble, 61, 11, screen, 0, 24, 16, 'right', 75).side).toBe('right');
	});

	it('moves a bubble beside its speaker off the key cap, to the nearer side with room', () => {
		const cap = { left: 600, top: 235, right: 690, bottom: 310 };
		// Clear of the cap: where it was.
		expect(bubbleSideClearOfCap(266, 700, 900, 190, cap, 171, 696, 5)).toMatchObject({ y: 266, off: 0 });
		// Across it, with room under the cap but not over it.
		expect(bubbleSideClearOfCap(266, 67, 700, 190, cap, 171, 696, 5)).toMatchObject({ y: 315 + 95, off: 0 });
		// Room over it too, and nearer: over.
		expect(bubbleSideClearOfCap(266, 67, 700, 190, cap, 20, 696, 5)).toMatchObject({ y: 230 - 95, off: 0 });
		// Room neither way: under the cap, and `off` says how much runs past the foot.
		expect(bubbleSideClearOfCap(266, 67, 700, 190, cap, 171, 400, 5)).toMatchObject({ y: 315 + 95, off: 105 });
		// Across the cap instead: whole on screen at the foot, or at the top if it is taller than the room.
		expect(bubbleSideClearOfCap(266, 67, 700, 190, cap, 171, 400, 5).onCap).toBe(305);
		expect(bubbleSideClearOfCap(266, 67, 700, 190, cap, 171, 300, 5).onCap).toBe(266);
	});

	it('narrows a bubble beside its speaker to the room there, or gives up under the floor', () => {
		// Half the troll's width is 0.65 of its 133 px height: its near edge at 640 + 86.45 + 22.
		const spot = bubbleBeside('right', head, feet, 633, 22, 1280, 24, 32)!;
		expect(spot.x).toBeCloseTo(748.45);
		expect(spot.width).toBeCloseTo(1280 - 24 - 748.45);
		expect(bubbleBeside('right', head, feet, 300, 22, 1280, 24, 32)!.width).toBe(300);
		expect(bubbleBeside('right', { x: 1100, y: 112 }, { x: 1100, y: 245 }, 633, 22, 1280, 24, 32)).toBeNull();
	});

	it('keeps a bubble beside its speaker under the top corners it would cross', () => {
		const name = { left: 1180, top: 69, right: 1256, bottom: 103 };
		const hearts = { left: 24, top: 24, right: 230, bottom: 210 };
		expect(clearBelow(700, 1256, [name, hearts], 65)).toBe(103);
		expect(clearBelow(700, 1256, [name, hearts], 65, 10)).toBe(113);
		expect(clearBelow(300, 600, [name, hearts], 65)).toBe(65);
		expect(clearBelow(24, 500, [name, hearts], 65)).toBe(210);
	});

	it('centres a bubble beside its speaker, whole between the top HUD and the foot of the screen', () => {
		expect(bubbleSideY(112, 245, 100, 65, 696)).toBeCloseTo(178.5);
		expect(bubbleSideY(40, 100, 190, 65, 696)).toBe(65 + 95);
		expect(bubbleSideY(650, 700, 100, 65, 696)).toBe(720 - 24 - 50);
	});

	it('keeps the top of a bubble beside its speaker in view when it is taller than its room', () => {
		expect(bubbleSideY(250, 330, 140, 113, 262)).toBe(262 - 70);
		expect(bubbleSideY(250, 330, 190, 113, 262)).toBe(113 + 95);
	});
});

describe('cardFrameSeconds', () => {
	/** Seconds of real time until a card of `seconds` finishes, at the given frame times. */
	const cardWall = (seconds: number, frames: (i: number) => number) => {
		let card = 0;
		let wall = 0;
		let slow = false;
		for (let i = 0; card < seconds; i++) {
			const dt = frames(i);
			card += cardFrameSeconds(dt, slow);
			slow = dt > CARD_HITCH_SECONDS;
			wall += dt;
		}
		return wall;
	};

	it('counts normal frames in full', () => {
		expect(cardFrameSeconds(1 / 60, false)).toBe(1 / 60);
		expect(cardFrameSeconds(1 / 60, true)).toBe(1 / 60);
		expect(cardWall(2, () => 1 / 60)).toBeCloseTo(2, 1);
	});

	it('clamps a lone hitch so it cannot eat the card unseen', () => {
		expect(cardFrameSeconds(3, false)).toBe(CARD_HITCH_SECONDS);
		// A 1.5 s hitch on the first frame leaves almost all of the card to see.
		expect(cardWall(2, (i) => (i === 0 ? 1.5 : 1 / 60))).toBeGreaterThan(1.5 + 1.8);
	});

	it('keeps to real time on a machine that stays slow (#169)', () => {
		expect(cardFrameSeconds(0.25, true)).toBe(0.25);
		// At 4 fps the 3.5 s chronicle card takes about 3.6 s, not the 8.75 s a per-frame clamp gave.
		expect(cardWall(3.5, () => 0.25)).toBeLessThan(3.5 + 0.25 + 0.1);
	});
});

describe('promptCost', () => {
	it('reads the price out of a prompt', () => {
		expect(promptCost('Pay 30')).toBe(30);
		expect(promptCost('Open')).toBeNull();
	});
});

describe('wantsDeflectHint', () => {
	it('hints at the first perched caster of a run', () => {
		expect(wantsDeflectHint({ shown: 0, deflected: false }, 4)).toBe(true);
		expect(wantsDeflectHint({ shown: 1, deflected: false, generation: 4 }, 4)).toBe(false);
	});

	it('hints the next heir again, but not the same heir after a reload', () => {
		const saved = { shown: 1, deflected: false, generation: 4 };
		expect(wantsDeflectHint(saved, 4)).toBe(false);
		expect(wantsDeflectHint(saved, 5)).toBe(true);
	});

	it('stops once the family has deflected, or after three runs', () => {
		expect(wantsDeflectHint({ shown: 1, deflected: true, generation: 4 }, 5)).toBe(false);
		expect(wantsDeflectHint({ shown: 2, deflected: false, generation: 4 }, 5)).toBe(true);
		expect(wantsDeflectHint({ shown: 3, deflected: false, generation: 4 }, 5)).toBe(false);
	});
});

describe('parleyEnded', () => {
	it('takes the talk prompt closing, once it has been open, as the fight starting', () => {
		expect(parleyEnded(true, false, true)).toBe(true);
		expect(parleyEnded(false, false, true)).toBe(false);
		expect(parleyEnded(true, true, true)).toBe(false);
	});

	it('is no fight when the prompt closed because the heir went down', () => {
		expect(parleyEnded(true, false, false)).toBe(false);
	});

	it('is no fight when the prompt is gone with the room', () => {
		expect(parleyEnded(true, null, true)).toBe(false);
	});
});

describe('sealStands', () => {
	const forestBroken = { 'seal-stone': { broken: true } };

	it("goes by the guardian's own seal when guardian/ names it", () => {
		expect(sealStands({ broken: false }, forestBroken)).toBe(true);
		expect(sealStands({ broken: true }, {})).toBe(false);
	});

	it('falls back to no seal broken anywhere', () => {
		expect(sealStands(undefined, {})).toBe(true);
		expect(sealStands(undefined, forestBroken)).toBe(false);
	});
});

describe('teachesCast (#417)', () => {
	it('teaches Cast when a find brings the first spell', () => {
		for (const source of ['chest', 'shrine', 'gift'] as const) expect(teachesCast(source, null, 'ember')).toBe(true);
	});

	it('stays quiet for a spell that came down the family', () => {
		// The heir starts the run with the family's Ember, and the inherited chest only hands over the gauntlets.
		expect(teachesCast('inherited-chest', 'ember', 'ember')).toBe(false);
		for (const source of ['inherited-chest', 'stash', 'relic'] as const) expect(teachesCast(source, null, 'ember')).toBe(false);
	});

	it('stays quiet for a find that brings no spell', () => {
		expect(teachesCast('chest', 'ember', 'ember')).toBe(false);
		expect(teachesCast('chest', null, null)).toBe(false);
	});
});

describe('hint caps for the third device (#426)', () => {
	it('names the first key or pad button, so a remap shows', () => {
		expect(actionCap(DEFAULT_BINDINGS, 'keyboard', 'interact')).toBe('E');
		expect(actionCap(DEFAULT_BINDINGS, 'keyboard', 'cast')).toBe('Q');
		expect(actionCap(DEFAULT_BINDINGS, 'gamepad', 'interact')).toBe('Y');
		expect(actionCap(DEFAULT_BINDINGS, 'gamepad', 'cast')).toBe('LB');
		const bindings = structuredClone(DEFAULT_BINDINGS);
		bindings.keyboard.interact = ['KeyF'];
		bindings.gamepad.cast = [];
		expect(actionCap(bindings, 'keyboard', 'interact')).toBe('F');
		expect(actionCap(bindings, 'gamepad', 'cast')).toBe('LB');
	});

	it('is the on-screen control on touch, with the spell on Cast', () => {
		expect(actionCap(DEFAULT_BINDINGS, 'touch', 'interact')).toEqual({ control: 'interact' });
		expect(actionCap(DEFAULT_BINDINGS, 'touch', 'cast', 'ember')).toEqual({ control: 'cast', spell: 'ember' });
	});

	it('tells caps apart: a key from a control, and one spell from another', () => {
		expect(capId('E')).toBe('E');
		expect(capId({ control: 'interact' })).not.toBe(capId({ control: 'attack' }));
		expect(capId({ control: 'cast', spell: 'ember' })).not.toBe(capId({ control: 'cast' }));
		// No key or pad button is named like a control.
		expect(capId({ control: 'interact' })).not.toBe('interact');
	});

	it('keeps a named key in the words of a line, and splits the line round a glyph', () => {
		const line = 'Ember found. Press \n to cast it.';
		expect(lineRoundCap(line, '\n', 'Q')).toEqual(['Ember found. Press Q to cast it.']);
		const cap = { control: 'cast', spell: 'ember' } as const;
		expect(lineRoundCap(line, '\n', cap)).toEqual(['Ember found. Press ', cap, ' to cast it.']);
		// A line that opens or closes with its cap has no empty piece.
		expect(lineRoundCap('\n casts it.', '\n', cap)).toEqual([cap, ' casts it.']);
	});
});

describe('showsSoundHint (#418)', () => {
	const base = { card: true, pad: true, waiting: true, showing: false, shownBefore: false };

	it('shows on the first card that finds a pad in use and the sound waiting', () => {
		expect(showsSoundHint(base)).toBe(true);
	});

	it('needs a card, a pad and the sound waiting', () => {
		expect(showsSoundHint({ ...base, card: false })).toBe(false);
		expect(showsSoundHint({ ...base, pad: false })).toBe(false);
		expect(showsSoundHint({ ...base, waiting: false })).toBe(false);
	});

	it('stays for the rest of its card, but never comes back on a later one', () => {
		expect(showsSoundHint({ ...base, showing: true, shownBefore: true })).toBe(true);
		expect(showsSoundHint({ ...base, shownBefore: true })).toBe(false);
	});
});

describe('besideKeepingMore', () => {
	const mine = { side: 'right', off: 40 };
	it('keeps its own side while the other is not tried or keeps no more on screen', () => {
		expect(besideKeepingMore({ side: 'right', off: 0 }, null)).toEqual({ side: 'right', off: 0 });
		expect(besideKeepingMore(mine, null)).toBe(mine);
		expect(besideKeepingMore(mine, { side: 'left', off: 40 })).toBe(mine);
		expect(besideKeepingMore(mine, { side: 'left', off: 60 })).toBe(mine);
	});

	it('takes the other side when it keeps more of the bubble on screen', () => {
		const other = { side: 'left', off: 12 };
		expect(besideKeepingMore(mine, other)).toBe(other);
	});
});

describe('clearAbove', () => {
	const buttons = [{ left: 400, top: 200, right: 560, bottom: 300 }];

	it('is the bottom when nothing is under the span', () => {
		expect(clearAbove(0, 300, buttons, 380)).toBe(380);
	});

	it('is the top of a box the span crosses, less the gap', () => {
		expect(clearAbove(350, 450, buttons, 380, 8)).toBe(192);
	});

	it('takes the highest of the boxes crossed', () => {
		expect(clearAbove(0, 600, [...buttons, { left: 500, top: 150, right: 560, bottom: 190 }], 380)).toBe(150);
	});
});

describe('the interact prompt on a small phone at large text (#515)', () => {
	const coins = { left: 15, top: 125, right: 148, bottom: 157 };
	const short = { left: 15, top: 160, right: 130, bottom: 190 };

	it('slides the toll prompt right off the coins while it still hangs over the post', () => {
		const prompt = { left: 54, top: 161, right: 259, bottom: 219 };
		expect(slideClear(prompt, [coins, short], 167, 568, 4, 8)).toBe(134 + 102.5);
		// Nothing crossed: where it was.
		expect(slideClear({ ...prompt, top: 200, bottom: 258 }, [coins], 167, 568, 4, 8)).toBe(156.5);
		// Slid that far it would no longer be over its post: left to go under them instead.
		expect(slideClear(prompt, [coins, short], 120, 568, 4, 8)).toBeNull();
	});

	it("puts the Talk chip beside the guardian's name it would cross, not under it", () => {
		const name = { left: 280, top: 24, right: 390, bottom: 104 };
		const hearts = { left: 15, top: 71, right: 143, bottom: 111 };
		const gen = { left: 450, top: 15, right: 555, bottom: 65 };
		const chip = { left: 267, top: 40, right: 301, bottom: 74 };
		expect(capBeside(chip, [name], [hearts, gen], 568, 8, 8)).toEqual({ x: 398 + 17, y: 81 });
		// No room on the right before the generation: on the left of the name.
		expect(capBeside(chip, [name], [hearts, { ...gen, left: 400 }], 568, 8, 8)).toEqual({ x: 272 - 17, y: 81 });
		// Clear of the name already, or no room either side: null, and it goes under the name as before.
		expect(capBeside({ ...chip, top: 110, bottom: 144 }, [name], [hearts, gen], 568, 8, 8)).toBeNull();
		expect(capBeside(chip, [{ ...name, left: 20, right: 548 }], [], 568, 8, 8)).toBeNull();
	});
});

describe('placeLetter', () => {
	const FRAME = 1 / 60;
	const start: LetterPlace = { at: 'foot', shown: true, free: 0, waited: 0 };
	/** Plays `seconds` of frames; `free(at, frame)` says which ends are free. */
	const play = (seconds: number, free: (at: string, frame: number) => boolean, from = start) => {
		const seen: LetterPlace[] = [];
		let asked = 0;
		let place = from;
		for (let i = 0; i < Math.round(seconds / FRAME); i++) seen.push((place = placeLetter(place, FRAME, (at) => (asked++, free(at, i)))));
		const all = [from, ...seen];
		const changes = (key: 'at' | 'shown') => all.filter((p, i) => i > 0 && p[key] !== all[i - 1]![key]).length;
		return { last: place, asked, moves: changes('at'), blinks: changes('shown') };
	};

	it('stays while its end is free, and swaps at once when only the other is', () => {
		expect(play(1, () => true).last).toEqual(start);
		expect(placeLetter(start, FRAME, (at) => at === 'head')).toMatchObject({ at: 'head', shown: true });
	});

	it('goes out of sight at once with both ends taken, and then does not swap ends every frame', () => {
		expect(placeLetter(start, FRAME, () => false).shown).toBe(false);
		const { last, moves, asked } = play(3, () => false);
		expect(last.shown).toBe(false);
		expect(moves).toBeLessThanOrEqual(3 / LETTER_RETURN_SECONDS + 1);
		// One end per frame, bar the first, which tries both.
		expect(asked).toBe(181);
	});

	it('stays out of sight while an end is free only for moments', () => {
		expect(play(4, (_, i) => i % 12 > 5).blinks).toBe(1);
	});

	it('leaves an end that keeps being taken again for one that stays free', () => {
		for (const end of ['foot', 'head']) {
			const other = end === 'foot' ? 'head' : 'foot';
			const hidden: LetterPlace = { at: end as LetterPlace['at'], shown: false, free: 0, waited: 0 };
			// Its own end is free for 0.1 s and taken for 0.1 s, over and over, whichever comes first.
			for (const first of [0, 6]) expect(play(0.55, (at, i) => at === other || (i + first) % 12 < 6, hidden).last).toMatchObject({ at: other, shown: true });
		}
	});

	it('does not swap ends every frame with both of them free only for moments', () => {
		expect(play(3, (_, i) => i % 2 === 0).moves).toBeLessThanOrEqual(31);
	});

	it('returns once an end has stayed free, whichever end that is', () => {
		const hidden = placeLetter(start, FRAME, () => false);
		expect(play(LETTER_RETURN_SECONDS - 0.05, () => true, hidden).last.shown).toBe(false);
		for (const end of ['foot', 'head']) expect(play(LETTER_RETURN_SECONDS * 2 + 0.1, (at) => at === end, hidden).last).toMatchObject({ at: end, shown: true });
	});
});

describe('headSpot', () => {
	const corners = [
		{ left: 0, top: 0, right: 270, bottom: 60 },
		{ left: 750, top: 0, right: 844, bottom: 55 },
	];

	it('is centred between the top corners, slid off a corner it would come near', () => {
		expect(headSpot({ width: 200, height: 75 }, corners, 844, 12, 16, 224)).toEqual({ x: 422, y: 12, width: 200 });
		expect(headSpot({ width: 300, height: 75 }, corners, 844, 12, 16, 224)).toEqual({ x: 436, y: 12, width: 300 });
	});

	it('is narrower where a corner has grown, and under the corners where that leaves too little', () => {
		const rich = [{ ...corners[0]!, right: 460 }, corners[1]!];
		expect(headSpot({ width: 300, height: 75 }, rich, 844, 12, 16, 224)).toEqual({ x: 605, y: 12, width: 258 });
		expect(headSpot({ width: 300, height: 75 }, rich, 844, 12, 16, 280)).toEqual({ x: 422, y: 68, width: 300 });
	});

	it('goes beside the bodies it would cover under the corners, on the side with more room', () => {
		const small = [{ left: 0, top: 0, right: 290, bottom: 50 }, { left: 470, top: 0, right: 568, bottom: 100 }];
		const pair = [{ left: 95, top: 130, right: 130, bottom: 190 }, { left: 150, top: 125, right: 180, bottom: 185 }];
		expect(headSpot({ width: 316, height: 75 }, small, 568, 6, 16, 224)).toEqual({ x: 284, y: 58, width: 316 });
		expect(headSpot({ width: 316, height: 75 }, small, 568, 6, 16, 224, pair)).toEqual({ x: 346, y: 108, width: 316 });
		// No side has room for it: it stays in the middle.
		expect(headSpot({ width: 316, height: 75 }, small, 568, 6, 16, 224, [{ left: 200, top: 60, right: 400, bottom: 160 }])).toEqual({ x: 284, y: 58, width: 316 });
	});
});

describe('headRoom', () => {
	it('is what the top corners leave between them, and less as one grows', () => {
		const name = { left: 750, top: 0, right: 844, bottom: 55 };
		const hearts = { left: 10, top: 10, right: 100, bottom: 30 };
		const coins = (right: number) => ({ left: 10, top: 40, right, bottom: 60 });
		expect(headRoom([hearts, coins(120), name], 844, 10)).toEqual({ left: 130, right: 740 });
		expect(headRoom([hearts, coins(141), name], 844, 10)).toEqual({ left: 151, right: 740 });
		expect(headRoom([], 844, 10)).toEqual({ left: 10, right: 834 });
	});
});

describe('placeFightLine (#711)', () => {
	const screen = { width: 844, height: 390 };
	const size = { width: 280, height: 50 };
	const hearts = { left: 10, top: 10, right: 200, bottom: 90 };
	const bar = { left: 240, top: 350, right: 600, bottom: 370 };
	const buttons = { left: 660, top: 280, right: 830, bottom: 370 };
	const hud = [hearts, bar, buttons];
	const NEW: FightLinePlace = { slot: null, waited: LETTER_RETURN_SECONDS };
	const place = (fight: { left: number; top: number; right: number; bottom: number }[], was = NEW, dt = 1 / 60) => placeFightLine(was, dt, size, screen, hud, fight, 16);
	const foot = { left: 400, top: 290, right: 430, bottom: 340 };

	it('is over the guardian\'s bar at the foot, else at the head, else at a side', () => {
		expect(place([])).toEqual({ slot: 0, waited: 0, at: { x: 282, y: 292 } });
		expect(place([foot])).toMatchObject({ slot: 1, at: { x: 282, y: 8 } });
		expect(place([foot, { left: 400, top: 20, right: 430, bottom: 70 }])).toMatchObject({ slot: 2, at: { x: 8, y: 170 } });
	});

	it('goes under the coins at a side, when large text brings their row down that far', () => {
		const coins = { left: 10, top: 150, right: 200, bottom: 190 };
		const middle = { left: 400, top: 20, right: 430, bottom: 340 };
		expect(placeFightLine(NEW, 1 / 60, size, screen, [hearts, coins, bar], [middle], 16)).toMatchObject({ slot: 2, at: { x: 8, y: 198 } });
	});

	it('stays while its place is clear, though an earlier one is too, and leaves it for a near miss only', () => {
		const at = place([foot]);
		expect(place([], at).slot).toBe(1);
		const brushing = { left: 400, top: 60, right: 430, bottom: 100 };
		expect(place([brushing], at).slot).toBe(1);
		expect(place([{ ...brushing, top: 50 }], at).slot).not.toBe(1);
	});

	it('goes with no place clear, and comes back once one has been for a moment', () => {
		const everywhere = { left: 0, top: 0, right: 844, bottom: 390 };
		const gone = place([everywhere], place([]));
		expect(gone.slot).toBeNull();
		const soon = place([], gone);
		expect(soon.slot).toBeNull();
		expect(place([], soon, LETTER_RETURN_SECONDS).slot).toBe(0);
	});
});

describe('thinLeft', () => {
	it('is thin over an enemy winding up, and a moment longer so two in turn do not flicker (#769)', () => {
		let left = thinLeft(0, 0.016, true, false);
		expect(left).toBe(THIN_HOLD_SECONDS);
		left = thinLeft(left, 0.2, false, false);
		expect(left).toBeGreaterThan(0);
		expect(thinLeft(left, 0.016, true, false)).toBe(THIN_HOLD_SECONDS);
		expect(thinLeft(left, 0.2, false, false)).toBe(0);
	});

	it('is solid at once while the part is needed', () => {
		expect(thinLeft(0.2, 0.016, true, true)).toBe(0);
	});
});
