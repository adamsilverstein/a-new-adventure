import type { GameContext } from '@core/context';
import type { GiftTier, HeirGift } from '@core/kingdom';
import { t } from '@core/strings';
import type { HeirLook, RoomId } from '@core/types';
import { START_ROOM } from '../world/rooms';
import { createHomeGlow, type HomeGlow } from './home-glow';
import { createHomeView, type HomeView } from './home-view';
import { planTale, type Deed, type TalePlan, type Telling } from './tale';

export const HOME_ID = 'village:home';
export const TELL_ID = 'village:tell';
/** Before the family house's door, a few steps from where the heir starts a run, so a new run never opens on the prompt. */
const DOOR = { x: -7.35, y: 0, z: -4 };
const DOOR_RADIUS = 1.35;

/** The fireside scene, in seconds of game time. */
export const FIRE_S = 11;
/** The press that chose the fire can't also skip it. */
const SKIP_AFTER_S = 0.8;
/** Between the heir earning the fire at home and the line that says so, so it doesn't talk over the bank. */
const OFFER_AFTER_S = 1.6;
const OFFER_MS = 5000;
/** After anyone's line has ended, before the offer's: news like a newly lit waystone comes first, and has its moment. */
export const QUIET_S = 8;
/** After "one more room" the heir is held this long, so the key or button that answered doesn't swing the sword. */
const LET_GO_S = 0.2;
const SKIP_ACTIONS = ['attack', 'interact', 'dash'] as const;

const ASK = 'home-ask';
const FIRE = 'home-fire';
const TELLING = 'home-telling';
/** The seal's own shot in guardian/, which the telling follows. */
const SEAL_SHOT = 'seal-break:kneel';

export const HOME_STRINGS: Record<string, string> = {
	'home.prompt': 'Rest by the fire',
	'home.offer': 'The fire is lit at home. You could rest there, if you like.',
	'home.ask.title': 'One more room, or home now?',
	'home.ask.body': 'You could hang up the sword and grow old by the fire. Your child would set out in your place.',
	'home.ask.gift.1': 'You would have time to make them a plain shield. It should turn one heavy blow. Small bites slip past.',
	'home.ask.gift.2': 'You would have time to make them a sound shield. It should turn two heavy blows. Small bites slip past.',
	'home.ask.gift.3': 'You would have time to make them a fine shield. It should turn three heavy blows. Small bites slip past.',
	'home.ask.nearly': 'With a little more brought home, you could make a better one.',
	'home.ask.go': 'One more room',
	'home.ask.stay': 'Stay by the fire',
	'home.fire.1': '{giver} came home, and stayed.',
	'home.fire.2': 'There were long evenings, and time to make one thing well.',
	'home.fire.3.1': 'A plain shield, for {heir}. "It will turn one blow. Choose which."',
	'home.fire.3.2': 'A sound shield, for {heir}. "It will turn two blows. Come home after that."',
	'home.fire.3.3': 'A fine shield, for {heir}. "It will turn three blows. See further than I did."',
};

/** What index.ts, which owns the heir's life, tells and does for the ending. */
export interface HomeHooks {
	/** An heir is out in the world, and has a reason to stop. */
	open(): boolean;
	coins(): number;
	gift(): { tier: GiftTier; nearly: boolean };
	/** Whether this heir has been told the fire is lit, and that they now have. */
	offered(): boolean;
	offer(): void;
	/** End this life: bank, write history, decide the next heir, save. */
	stay(): { giver: HeirLook; heir: HeirLook; heirName: string; gift: HeirGift };
	/** The scene is over: hand on. */
	done(): void;
	/** The river seal is broken and the family hasn't been told (#803), with an heir out in the world to do it. */
	untold(): boolean;
	/** Who tells it, the family before them, and a deed for each. */
	tale(): { deeds: Deed[]; teller: HeirLook; family: HeirLook[] };
	/** The family has been told: once, for good. */
	told(): void;
}

/**
 * Coming home for good (#589): the family house's door once an heir has a reason
 * to stop, the question it asks, and the fireside scene. Only `hooks.stay()` changes the save.
 */
export function createHome(ctx: GameContext, hooks: HomeHooks) {
	const view: HomeView | null = ctx.overlay ? createHomeView(ctx.overlay, (stay) => answer(stay)) : null;
	const glow: HomeGlow | null = ctx.scene ? createHomeGlow(ctx.scene, DOOR) : null;
	let offDoor: (() => void) | null = null;
	let offTell: (() => void) | null = null;
	let phase: 'away' | 'asking' | 'letting-go' | 'fire' | 'telling' = 'away';
	/** The tale being told, and the scene core/setpiece.ts draws. */
	let tale: (TalePlan & { scene: Telling }) | null = null;
	/** The seal's shot is over: the telling starts on the next step, once every system has heard. */
	let sealShown = false;
	/** When a press may next do something in the telling. */
	let pressFrom = 0;
	/** When the phase began, on the game's clock. */
	let since = 0;
	let offerAt: number | null = null;
	let quietAt = 0;
	const offBark = ctx.bus.on('bark:show', ({ durationMs }) => void (quietAt = Math.max(quietAt, ctx.time.elapsed + durationMs / 1000 + QUIET_S)));

	const elapsed = (): number => ctx.time.elapsed - since;
	const to = (next: typeof phase): void => {
		phase = next;
		since = ctx.time.elapsed;
	};
	/** The family hears of the seal before anyone settles down. */
	const untold = (): boolean => phase === 'away' && hooks.untold();
	const open = (): boolean => phase === 'away' && hooks.open() && !hooks.untold();
	const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const offSeal = ctx.bus.on('cinematic:ended', ({ id }) => void (id === SEAL_SHOT && (sealShown = true)));

	function ask(): void {
		if (!open()) return;
		to('asking');
		ctx.bus.emit('cinematic:started', { id: ASK });
		ctx.bus.emit('home:asked', { generation: ctx.kingdom.get().generation, coins: hooks.coins() });
		view?.ask(hooks.gift());
	}

	function answer(stay: boolean): void {
		if (phase !== 'asking') return;
		view?.close();
		ctx.bus.emit('home:answered', { generation: ctx.kingdom.get().generation, stay });
		if (!stay) return to('letting-go');
		const { giver, heir, heirName, gift } = hooks.stay();
		to('fire');
		ctx.bus.emit('cinematic:ended', { id: ASK });
		ctx.bus.emit('cinematic:started', { id: FIRE });
		ctx.bus.emit('home:fire', { giver, heir, tier: gift.tier, seconds: FIRE_S, still: reducedMotion() });
		view?.fire([t('home.fire.1', { giver: gift.from }), t('home.fire.2'), t(`home.fire.3.${gift.tier}`, { heir: heirName })]);
	}

	/** By the fire, the living heir tells the whole family's story. Whole from here on: a wound can't cut it short. */
	function tell(): void {
		if (!untold()) return;
		const { deeds, teller, family } = hooks.tale();
		const plan = planTale(deeds);
		tale = { ...plan, scene: { teller, family, comes: plan.comes, seconds: plan.seconds, still: reducedMotion() } };
		to('telling');
		pressFrom = SKIP_AFTER_S;
		ctx.bus.emit('heal:request', { amount: Number.MAX_SAFE_INTEGER, sourceId: TELLING });
		ctx.bus.emit('cinematic:started', { id: TELLING });
		ctx.bus.emit('home:telling', { ...tale.scene, at: 0 });
		view?.fire(plan.pages.map((p) => p.text), plan.pages.map((p) => p.at));
	}

	/** One press brings the last picture, a second ends the scene. */
	function tellOn(): void {
		if (!tale) return;
		const pressed = elapsed() >= pressFrom && SKIP_ACTIONS.some((a) => ctx.input.pressed(a));
		if (pressed && elapsed() < tale.closeAt) {
			since = ctx.time.elapsed - tale.closeAt;
			pressFrom = tale.closeAt + SKIP_AFTER_S;
			ctx.bus.emit('home:telling', { ...tale.scene, at: tale.closeAt });
		} else if (pressed || elapsed() >= tale.seconds) {
			hooks.told();
			// Behind the picture still: the room changes before the scene goes.
			ctx.bus.emit('home:return', {});
			ctx.input.endStep(SKIP_ACTIONS);
			// The tale's last words are left alone a while, before the fire is offered too.
			quietAt = Math.max(quietAt, ctx.time.elapsed + QUIET_S);
			return reset();
		}
		view?.fireAt(elapsed());
	}

	/** Drop whatever is up without an answer. */
	function reset(): void {
		view?.close();
		offerAt = null;
		if (phase === 'away') return;
		const id = phase === 'fire' ? FIRE : phase === 'telling' ? TELLING : ASK;
		tale = null;
		to('away');
		ctx.bus.emit('cinematic:ended', { id });
	}

	function offer(): void {
		if (hooks.offered() || !offDoor || !open()) return void (offerAt = null);
		offerAt ??= ctx.time.elapsed + OFFER_AFTER_S;
		if (ctx.time.elapsed < Math.max(offerAt, quietAt)) return;
		offerAt = null;
		hooks.offer();
		ctx.bus.emit('home:offered', { generation: ctx.kingdom.get().generation });
		ctx.bus.emit('bark:show', { id: 'home.offer', text: t('home.offer'), speaker: null, position: null, durationMs: OFFER_MS, channel: 'bark' });
	}

	const close = (): void => {
		offDoor?.();
		offTell?.();
		offDoor = offTell = null;
	};

	ctx.debug.action('homeAnswer', ((stay: boolean) => answer(stay)) as never);
	ctx.debug.expose('home', () => ({ phase, open: open(), seconds: phase === 'fire' || phase === 'telling' ? elapsed() : 0, untold: hooks.untold(), closeAt: tale?.closeAt ?? null }));

	return {
		/** The heir has chosen the fire, and the next has not been handed to yet. */
		get staying(): boolean {
			return phase === 'fire';
		},
		/** The family is being told of the river seal. */
		get telling(): boolean {
			return phase === 'telling';
		},
		enter(roomId: RoomId): void {
			close();
			if (roomId !== START_ROOM) return;
			offDoor = ctx.entities.interactables.add({
				id: HOME_ID,
				roomId,
				radius: DOOR_RADIUS,
				prompt: 'home.prompt',
				labelled: true,
				position: () => DOOR,
				enabled: open,
				interact: ask,
			});
			offTell = ctx.entities.interactables.add({
				id: TELL_ID,
				roomId,
				radius: DOOR_RADIUS,
				prompt: 'tale.prompt',
				labelled: true,
				position: () => DOOR,
				enabled: untold,
				interact: tell,
			});
		},
		leave(): void {
			close();
			if (phase !== 'fire' && phase !== 'telling') reset();
		},
		reset,
		update(): void {
			if (sealShown) {
				sealShown = false;
				tell();
			}
			offer();
			if (phase === 'telling') return tellOn();
			if (phase === 'letting-go' && elapsed() >= LET_GO_S) {
				to('away');
				ctx.bus.emit('cinematic:ended', { id: ASK });
			}
			if (phase !== 'fire') return;
			view?.fireAt(elapsed() / FIRE_S);
			const skipped = elapsed() >= SKIP_AFTER_S && SKIP_ACTIONS.some((a) => ctx.input.pressed(a));
			if (elapsed() < FIRE_S && !skipped) return;
			reset();
			hooks.done();
		},
		frame(realDt: number): void {
			view?.poll(realDt);
			glow?.update(offDoor !== null && phase !== 'fire' && phase !== 'telling' && (hooks.open() || hooks.untold()), realDt);
		},
		dispose(): void {
			offBark();
			offSeal();
			close();
			view?.dispose();
			glow?.dispose();
		},
	};
}
