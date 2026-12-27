import { t } from '@core/strings';
import type { HeirLook, ItemSource, RoomId } from '@core/types';
import type { DoorTell, RoomDef } from '../world/rooms';
import type { GuardianDeed, HeirEntry, HeirFind } from './family';
import type { Goal } from './goal';
import { mapBands, type MapRoom } from './mapgrid';

const SVG = 'http://www.w3.org/2000/svg';

/** Readable text for a string-table key, or the id prettified when no system registered one. */
function label(key: string, id: string): string {
	const text = t(key);
	return text === key ? id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) : text;
}

export const roomName = (rooms: Record<RoomId, RoomDef>, id: RoomId) => label(rooms[id]?.name ?? `room.${id}`, id);
export const itemName = (id: string) => label(`item.${id}`, id);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
	const node = Object.assign(document.createElement(tag), props);
	node.append(...children);
	return node;
}

function svg(viewBox: string, className: string, ...paths: { d: string; fill?: string; stroke?: string }[]): SVGSVGElement {
	const root = document.createElementNS(SVG, 'svg');
	root.setAttribute('viewBox', viewBox);
	root.setAttribute('class', className);
	root.setAttribute('aria-hidden', 'true');
	for (const p of paths) {
		const path = document.createElementNS(SVG, 'path');
		path.setAttribute('d', p.d);
		path.setAttribute('fill', p.fill ?? 'none');
		if (p.stroke !== 'none') path.setAttribute('stroke', p.stroke ?? 'currentColor');
		path.setAttribute('stroke-width', '1.5');
		path.setAttribute('stroke-linecap', 'round');
		path.setAttribute('stroke-linejoin', 'round');
		root.append(path);
	}
	return root;
}

/** One shape per tell, so the map reads without colour. Same vocabulary as the door tells. */
const TELL_ICONS: Record<DoorTell['kind'], string> = {
	'collapsed-floor': 'M3 2l3 4-2 3 4 3-1 3',
	flooded: 'M1 6q2-2 4 0t4 0 4 0 M1 11q2-2 4 0t4 0 4 0',
	'opened-wall': 'M1 3h5v10H1z M10 3h5v10h-5z',
	overgrown: 'M8 15V7 M8 9Q3 8 3 3q5 1 5 6 M8 7q4-1 5-5-4 0-5 5',
	scorched: 'M8 15c-4 0-5-4-3-7 1 2 2 2 2 0 0-3 2-5 2-6 1 3 4 5 4 8s-2 5-5 5z',
	barricaded: 'M2 3l12 10 M14 3L2 13 M1 8h14',
	cleared: 'M3 9h10v5H3z M5 9V6 M11 9V5 M8 9V7',
	mended: 'M1 7h14 M1 10h14 M3 7v3 M7 7v3 M11 7v3 M2 10l-1 4 M14 10l1 4',
	silted: 'M1 12q3-3 7-1t7-1 M3 8q2-1 4 0 M9 6q2-1 4 0',
};

export const tellIcon = (kind: DoorTell['kind']) => svg('0 0 16 16', `map-icon map-tell-${kind}`, { d: TELL_ICONS[kind] });
const stashIcon = () => svg('0 0 16 16', 'map-mark map-stash', { d: 'M8 1l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V3z M8 5v5 M5.5 7.5h5' });
/** The goal's mark (#437): a star, on the seal's room or on the way towards it. */
export const goalIcon = (className = 'map-goal-star') => svg('0 0 16 16', className, { d: 'M8 1l2.1 4.6 5 .5-3.8 3.3 1.1 4.9L8 11.8l-4.4 2.5 1.1-4.9L.9 6.1l5-.5z', fill: 'currentColor', stroke: 'none' });
const relicIcon = () => svg('0 0 16 16', 'map-mark map-relic', { d: 'M5 5h6l2 4c1 3-1 6-5 6s-6-3-5-6z M6 5l-1-3h6l-1 3' });

/** Cheap, stable hash of a seed to [0, 1). */
function rand(seed: number, salt: number): number {
	let h = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
	h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
	return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

const SKIN = ['#f1c7a0', '#e2a57e', '#c98b62', '#9c6644', '#6f4630'];
const HAIR = ['#8a3b1e', '#3b2a20', '#c89a4a', '#5a3a28', '#1f1a17', '#a0522d'];

/**
 * A flat placeholder portrait drawn from the heir's look (#59 brings
 * `buildHeir(look)`, rendered once to a canvas, to replace it). Deterministic:
 * the same look always gives the same face; age greys the hair.
 */
export function portrait(look: HeirLook | null, name: string, generation: number): SVGSVGElement {
	const seed = look?.seed ?? generation * 7919 + name.length;
	const age = look?.age ?? 'adult';
	const skin = SKIN[Math.floor(rand(seed, 1) * SKIN.length)];
	const hair = age === 'old' ? '#d8d2c8' : HAIR[Math.floor(rand(seed, 2) * HAIR.length)];
	const beard = age !== 'young' && rand(seed, 3) > 0.45;
	const root = svg(
		'0 0 48 48',
		'family-portrait',
		{ d: 'M0 0h48v48H0z', fill: '#3a3344', stroke: 'none' },
		{ d: 'M8 48c0-9 7-14 16-14s16 5 16 14z', fill: rand(seed, 4) > 0.5 ? '#5f8a4a' : '#3f5f8a', stroke: 'none' },
		{ d: 'M24 9a11 12 0 1 1 0 24a11 12 0 1 1 0-24z', fill: skin, stroke: 'none' },
		{ d: 'M13 21c0-9 5-13 11-13s11 4 11 13c-3-4-7-6-11-6s-8 2-11 6z', fill: hair, stroke: 'none' },
		{ d: 'M20 21v1 M28 21v1', stroke: '#2a2018' },
	);
	if (beard) root.append(...svg('0 0 48 48', '', { d: 'M16 25c1 7 4 9 8 9s7-2 8-9c-2 3-5 4-8 4s-6-1-8-4z', fill: hair, stroke: 'none' }).childNodes);
	root.setAttribute('aria-hidden', 'false');
	root.setAttribute('role', 'img');
	root.setAttribute('aria-label', t('family.portrait', { heir: name }));
	return root;
}

/** A name or label mid-sentence: "Fell in the pot corridor". */
const inSentence = (text: string) => text.replace(/^./, (c) => c.toLowerCase());

function fateText(heir: HeirEntry, rooms: Record<RoomId, RoomDef>): string {
	const room = heir.roomId ? inSentence(roomName(rooms, heir.roomId)) : '';
	return t(`family.fate.${heir.fate}`, { room });
}

function stateText(rooms: Record<RoomId, RoomDef>, roomId: RoomId, stateId: string): string {
	const state = rooms[roomId]?.states[stateId];
	return state?.tell ? label(state.tell.label, stateId) : (state?.label ?? stateId);
}

/**
 * An heir's coin lines: banked, dropped at death, then where the dropped coins
 * are now. The dropped line shows whenever any were lost, so coins past the
 * relic cap aren't hidden behind a partial recovery. When all of them still
 * lie in one place, that one line says both.
 */
export function coinLines(heir: HeirEntry, rooms: Record<RoomId, RoomDef>): string[] {
	const lines: string[] = [];
	if (heir.coinsBanked) lines.push(t('family.banked', { coins: heir.coinsBanked }));
	const allWaiting = heir.waiting.length === 1 && heir.waiting[0]!.coins === heir.coinsLost && !heir.recovered.length;
	if (heir.coinsLost && !allWaiting && !heir.thief) lines.push(t('family.lost', { coins: heir.coinsLost }));
	for (const r of heir.waiting) lines.push(t('family.waiting', { coins: r.coins, room: inSentence(roomName(rooms, r.roomId)) }));
	if (heir.thief) lines.push(t(heir.thief.coins ? 'family.thief' : 'family.thief.bare', { enemy: heir.thief.name, coins: heir.thief.coins, room: inSentence(roomName(rooms, heir.thief.roomId)) }));
	if (heir.cape) lines.push(t('family.cape', { heir: heir.cape.by, enemy: heir.cape.from }));
	for (const r of heir.recovered) lines.push(t('family.recovered', { coins: r.coins, heir: r.by }));
	return lines;
}

/** One line per guardian outcome. A `Record`, so a new `GuardianOutcome` fails the build until it has a line. */
export const GUARDIAN_LINES: Record<GuardianDeed['outcome'], string> = {
	met: 'family.guardian.met',
	spared: 'family.guardian.spared',
	slain: 'family.guardian.slain',
	passed: 'family.guardian.passed',
	paid: 'family.guardian.paid',
};

/** A string keyed by region, or the plain key's text for a region without one. */
function byArea(key: string, area: string | null): string {
	const text = area ? t(`${key}.${area}`) : key;
	return text === key || text === `${key}.${area}` ? t(key) : text;
}

/** "Paid the bridge troll's toll": the guardian is named by its region. */
export const guardianLine = (deed: Pick<GuardianDeed, 'area' | 'outcome'>) => t(GUARDIAN_LINES[deed.outcome], { guardian: byArea('family.guardian.name', deed.area) });

export const sealLine = (seal: { area: string | null }) => byArea('family.seal', seal.area);

/** The order a room's ways are read out in. */
const SIDES = ['north', 'east', 'south', 'west'] as const;

const LIST = new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' });

/** "After their time, the river rose over the mill race and the weir". With no visited room to name, just that it rose. */
export function turnLine(turn: HeirEntry['turns'][number], rooms: Record<RoomId, RoomDef>): string {
	if (!turn.rooms.length) return t(`family.turn.${turn.kind}.unseen`);
	const names = turn.rooms.map((id) => t('family.turn.room', { room: inSentence(roomName(rooms, id)) }));
	return t(`family.turn.${turn.kind}`, { rooms: LIST.format(names) });
}

/**
 * How each item with its own family-tree line (`item.<id>.tree`, magic/'s) has to be got for that
 * line to be true: the source, and the room when the line names a place. Any other find of the item,
 * and every item not here, reads "Found the {item}". Add an entry with each new `.tree` line.
 */
export const TREE_LINES: Readonly<Record<string, { source: ItemSource; roomId?: RoomId }>> = {
	'kingfisher-feather': { source: 'chest', roomId: 'fishers-hut' },
	'skipping-stone': { source: 'shrine', roomId: 'heron-island' },
	'reed-whistle': { source: 'shrine', roomId: 'heron-island' },
	'willow-band': { source: 'shrine', roomId: 'heron-island' },
	'ferrymans-coin': { source: 'gift', roomId: 'ferry-landing' },
	'lantern-moth': { source: 'chest', roomId: 'otter-holt' },
	// Only the troll gives it, and the line names no room.
	'bridge-iron': { source: 'gift' },
};

/**
 * A find's line on the Family tab: the item's own tree line when it holds for this find, else "Found the {item}".
 * The text lint wants a tree line to end with a full stop; the card's other lines have none, so it is trimmed here.
 */
export function findLine(find: HeirFind): string {
	const when = TREE_LINES[find.itemId];
	const key = `item.${find.itemId}.tree`;
	const line = t(key);
	if (when && line !== key && find.source === when.source && (!when.roomId || find.roomId === when.roomId)) return line.replace(/\.$/, '');
	return t('family.found', { item: inSentence(itemName(find.itemId)) });
}

/** The Family tab: one card per heir, oldest first, with the whole letter each left (#634), each focusable so a pad can scroll the list. */
export function renderFamily(list: HTMLElement, heirs: HeirEntry[], rooms: Record<RoomId, RoomDef>): void {
	list.replaceChildren();
	for (const heir of heirs) {
		const facts = el('ul', { className: 'family-facts' });
		const fact = (cls: string, text: string, icon?: SVGSVGElement) => facts.append(el('li', { className: cls }, ...(icon ? [icon] : []), text));
		for (const text of coinLines(heir, rooms)) fact('family-coins', text);
		for (const c of heir.changes) fact('family-change', t(c.reason === 'time' ? 'family.change.time' : 'family.change', { room: inSentence(roomName(rooms, c.roomId)), state: inSentence(stateText(rooms, c.roomId, c.to)) }), rooms[c.roomId]?.states[c.to]?.tell ? tellIcon(rooms[c.roomId].states[c.to].tell!.kind) : undefined);
		for (const find of heir.finds) fact('family-find', findLine(find));
		if (heir.gift) fact('family-gift', t(`family.gift.${heir.gift.tier}`, { heir: heir.gift.to }));
		if (heir.stashed) fact('family-stash', t('family.stashed', { item: inSentence(itemName(heir.stashed)) }), stashIcon());
		for (const deed of heir.guardians) fact('family-guardian', guardianLine(deed));
		for (const seal of heir.seals) fact('family-seal', sealLine(seal));
		for (const turn of heir.turns) fact('family-turn', turnLine(turn, rooms), tellIcon(turn.kind === 'flood' ? 'flooded' : 'silted'));
		if (!facts.childElementCount) fact('family-none', t('family.none'));
		const name = el('h3', { className: 'family-name' }, heir.name);
		const card = el(
			'li',
			{ className: `family-heir family-${heir.fate}`, tabIndex: 0, id: `family-${heir.generation}` },
			portrait(heir.look, heir.name, heir.generation),
			el('div', { className: 'family-text' }, el('p', { className: 'family-gen' }, t('family.generation', { generation: heir.generation })), name, el('p', { className: 'family-fate' }, fateText(heir, rooms)), facts),
			...(heir.letter ? [el('figure', { className: 'family-letter' }, el('figcaption', {}, t('family.letter')), el('blockquote', {}, heir.letter))] : []),
		);
		card.setAttribute('aria-labelledby', `family-${heir.generation}-name`);
		name.id = `family-${heir.generation}-name`;
		list.append(card);
	}
}

/**
 * Screen-reader and detail-line text for one map room. `notesFirst` puts what is in the room ahead of
 * how it changed: the short screen's line is cut at two lines, and that must never cut a coin count (#364).
 */
export function describeRoom(room: MapRoom, rooms: Record<RoomId, RoomDef>, notesFirst = false): string {
	const name = t('map.room', { room: roomName(rooms, room.roomId), area: t(`map.area.${room.area}`) });
	const change = room.stateLabel ? t(room.turn ? `map.changed.${room.turn}` : 'map.changed', { generation: room.changedInGeneration, state: room.stateLabel }) : t('map.unchanged');
	const notes = room.relics.map((relic) => t('map.relic', { heir: relic.heirName, coins: relic.coins }));
	if (room.thief) notes.unshift(t(room.thief.coins ? 'map.thief' : 'map.thief.bare', { enemy: room.thief.name, heir: room.thief.heirName, coins: room.thief.coins }));
	if (room.stash) notes.push(t('map.stash'));
	// Where to go next (#437). On the short screen these come last: the goal has its own line there, and the cut must spare the coins.
	const ways: string[] = [];
	if (room.goal) ways.push(t('map.goal.here'));
	const sides = SIDES.filter((side) => room.ways.some((w) => w.side === side)).map((side) => t(`map.side.${side}`));
	if (sides.length) ways.push(t('map.way', { sides: LIST.format(sides) }));
	const leads = room.ways.find((w) => w.goal);
	if (leads) ways.push(t(leads.nearest ? 'map.goal.leads.nearest' : 'map.goal.leads', { side: t(`map.side.${leads.side}`) }));
	const here = room.current ? [t('map.here')] : [];
	return (notesFirst ? [name, ...notes, ...here, change, ...ways] : [name, change, ...notes, ...ways, ...here]).join('. ') + '.';
}

/**
 * The Map tab's goal line (#437): the next seal by its region, then where its mark is on the map.
 * With every seal broken it says so.
 */
export function goalLine(goal: Goal | null, rooms: Record<RoomId, RoomDef>, allSeen = false): string {
	if (!goal) return t(allSeen ? 'map.goal.done' : 'map.goal.shut');
	const next = goal.seal ? byArea('map.goal', goal.seal.area) : t('map.goal.seals');
	if (goal.known && goal.seal) return t('map.goal.known', { goal: next, room: inSentence(roomName(rooms, goal.seal.roomId)) });
	return goal.way ? t('map.goal.way', { goal: next, room: inSentence(roomName(rooms, goal.way.roomId)) }) : next;
}

/** Where the map's view starts in `panel`: its top edge, or the foot of the goal line while that is pinned there (#437). */
function viewTop(panel: HTMLElement): number {
	const top = panel.getBoundingClientRect().top + panel.clientTop;
	const goal = panel.querySelector<HTMLElement>(':scope > .map-goal');
	return goal && getComputedStyle(goal).position === 'sticky' ? Math.max(top, goal.getBoundingClientRect().bottom) : top;
}

/**
 * The Map tab: known rooms on a grid, each a button that shows its details below. Returns a call that
 * writes the shown room's line again and, if that room has focus and was in view, keeps it in view, for
 * when the layout turns short or tall under it (#375). `onLine` runs each time the line may have changed.
 */
export function renderMap(grid: HTMLElement, detail: HTMLElement, known: MapRoom[], rooms: Record<RoomId, RoomDef>, onLine: () => void = () => {}): (opts?: { here?: boolean }) => void {
	grid.replaceChildren();
	if (!known.length) return () => {};
	const minX = Math.min(...known.map((r) => r.cell.x));
	const minY = Math.min(...known.map((r) => r.cell.y));
	const maxX = Math.max(...known.map((r) => r.cell.x));
	const maxY = Math.max(...known.map((r) => r.cell.y));
	// Rows and columns with no known room shrink to a gap: distance still reads, without a wall of empty space.
	const track = (from: number, to: number, used: Set<number>, size: string) =>
		Array.from({ length: to - from + 1 }, (_, i) => (used.has(from + i) ? size : 'var(--map-empty)')).join(' ');
	// The first column is room for the region names; each region's rows sit on a band (the forest, the river above it).
	const usedX = new Set(known.map((r) => r.cell.x));
	grid.style.gridTemplateColumns = `var(--map-band-name) ${track(minX, maxX, usedX, 'var(--map-col)')}`;
	// How many columns hold rooms and how many are gaps, so a room's column can narrow to fit the panel (#458).
	grid.style.setProperty('--map-cols', String(usedX.size));
	grid.style.setProperty('--map-gaps', String(maxX - minX + 1 - usedX.size));
	grid.style.gridTemplateRows = track(minY, maxY, new Set(known.map((r) => r.cell.y)), 'var(--map-row)');
	for (const band of mapBands(known)) {
		// The name is the band's child, so it sticks only as far as its own band runs.
		const name = el('span', { className: 'map-band-name' }, t(`map.area.${band.area}`).replace(/^./, (c) => c.toUpperCase()));
		const strip = el('div', { className: `map-band map-band-${band.area}` }, name);
		strip.style.gridRow = `${band.from - minY + 1} / ${band.to - minY + 2}`;
		strip.dataset.area = name.dataset.area = band.area;
		// Each room's label names its region, so the bands are for the eye only.
		strip.setAttribute('aria-hidden', 'true');
		grid.append(strip);
	}
	// The short layout shows two lines at a time, so there it leads with the room's pouches and chest.
	const line = (room: MapRoom) => describeRoom(room, rooms, !!detail.closest('[data-compact]'));
	let shown: { room: MapRoom; visible: () => boolean; reveal: () => void } | undefined;
	/** Brings the heir's room into view without focusing it, for a map reached by its tab (#503). */
	let revealHere: (() => void) | undefined;
	/** The shown room was in view after the player's last scroll. A resize is too late to ask: the layout has moved by then. */
	let inView = false;
	const scroller = detail.parentElement;
	/** Where the map or a new layout last left the panel. A scroll event that finds it there is not the player's. */
	let settled = { top: -1, left: -1 };
	const settle = () => {
		if (scroller) settled = { top: scroller.scrollTop, left: scroller.scrollLeft };
	};
	// A property, not a listener: each drawing of the map replaces the last one's.
	if (scroller)
		scroller.onscroll = () => {
			if (scroller.scrollTop === settled.top && scroller.scrollLeft === settled.left) return;
			settle();
			inView = !!shown?.visible();
		};
	for (const room of known) {
		const text = describeRoom(room, rooms);
		const marks = el('span', { className: 'map-marks' });
		if (room.relics.length || room.thief) marks.append(relicIcon());
		if (room.stash) marks.append(stashIcon());
		const marked = marks.childElementCount;
		const cell = el(
			'button',
			{ type: 'button', className: 'map-room', id: `map-${room.roomId}` },
			...room.links.map((side) => el('span', { className: `map-link map-link-${side}` })),
			...room.ways.map((way) => {
				// A ring in the gap on the door's side, or the goal's star when the way leads to the next seal.
				const stub = el('span', { className: `map-way map-way-${way.side}` }, way.goal ? goalIcon() : '');
				stub.dataset.side = way.side;
				if (way.shift) stub.dataset.shift = String(way.shift);
				if (way.goal) stub.dataset.goal = 'true';
				return stub;
			}),
			room.goal ? goalIcon('map-goal-star map-goal-here') : '',
			room.tell ? tellIcon(room.tell.kind) : '',
			el('span', { className: 'map-name' }, roomName(rooms, room.roomId)),
			marks,
		);
		cell.style.gridColumn = String(room.cell.x - minX + 2);
		cell.style.gridRow = String(room.cell.y - minY + 1);
		// Map cells, for direction moves (the grid tracks are not to scale once empty rows shrink).
		cell.dataset.x = String(room.cell.x);
		cell.dataset.y = String(room.cell.y);
		cell.setAttribute('aria-label', text);
		if (room.current) cell.setAttribute('aria-current', 'location');
		cell.dataset.area = room.area;
		if (room.tell) cell.dataset.tell = room.tell.kind;
		if (room.goal) cell.dataset.goal = 'true';
		if (marked) cell.dataset.marks = String(marked);
		// The line is pinned to the foot of the scrolling panel: bring the selected room, and its focus ring, clear of it.
		const reveal = () => {
			const panel = detail.parentElement;
			if (!panel) return;
			cell.scrollIntoView({ block: 'nearest' });
			const ring = 0.4 * parseFloat(getComputedStyle(cell).fontSize);
			const box = cell.getBoundingClientRect();
			const under = box.bottom + ring - detail.getBoundingClientRect().top;
			// `nearest` parks a room flush with the panel's top edge, which would clip its ring there.
			const over = viewTop(panel) - (box.top - ring);
			if (under > 0) panel.scrollTop += under;
			else if (over > 0) panel.scrollTop -= over;
			// And sideways, where a map wider than the panel scrolls (#364).
			const left = panel.getBoundingClientRect().left + panel.clientLeft;
			const before = left - (box.left - ring);
			const after = box.right + ring - (left + panel.clientWidth);
			if (before > 0) panel.scrollLeft -= before;
			else if (after > 0) panel.scrollLeft += after;
		};
		// Some of the room shows between the panel's top and the line.
		const visible = () => {
			const panel = detail.parentElement;
			if (!panel) return false;
			const box = cell.getBoundingClientRect();
			const view = panel.getBoundingClientRect();
			const left = view.left + panel.clientLeft;
			return box.bottom > viewTop(panel) && box.top < detail.getBoundingClientRect().top && box.right > left && box.left < left + panel.clientWidth;
		};
		if (room.current) revealHere = reveal;
		cell.addEventListener('focus', () => {
			// On a later reline only while the room still has focus and was not scrolled out of view: a map taken
			// somewhere else by wheel stays where it was put (#389).
			shown = {
				room,
				visible,
				reveal: () => {
					if (document.activeElement === cell && inView) reveal();
				},
			};
			detail.textContent = line(room);
			// A short screen's line scrolls (#516): a new room's line reads from its start.
			detail.scrollTop = 0;
			onLine();
			reveal();
			inView = true;
			settle();
		});
		grid.append(cell);
	}
	const here = known.find((r) => r.current);
	shown = here && { room: here, visible: () => false, reveal: () => {} };
	/** Writes the line for the room shown. With `here`, also brings the heir's room into view, focused or not. */
	const write = (opts?: { here?: boolean }) => {
		const text = shown ? line(shown.room) : '';
		// Only when it differs: the line is read out, and the same words set again would be read again.
		if (detail.textContent !== text) {
			detail.textContent = text;
			detail.scrollTop = 0;
		}
		onLine();
		// The panel and the line have new sizes too, so a room with focus may have gone under one of them.
		if (opts?.here && revealHere) {
			revealHere();
			inView = true;
		} else shown?.reveal();
		settle();
	};
	write();
	return write;
}
