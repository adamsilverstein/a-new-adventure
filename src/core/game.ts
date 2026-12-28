import { EventBus } from './bus';
import { watchCalm } from './calm';
import type { GameContext, GameSystem } from './context';
import { Debug } from './debug';
import { Entities, newRunState } from './entities';
import type { GameEvents } from './events';
import { bootDevice, Input } from './input/input';
import { KingdomStore, watchForNewerSave } from './kingdom';
import { FixedLoop, GameTime } from './loop';
import { TEST_FLAGS_ENABLED, type GameOptions } from './options';
import { createPhysics } from './physics';
import { type AirLevel, DESKTOP_TUNING, PHONE_TUNING, QUALITY_LEVELS, QualityGovernor } from './quality';
import { CompileAhead } from './compile-ahead';
import { createRenderSetup } from './renderer';
import { Rng } from './rng';
import { createSetPieces } from './setpiece';
import { SettingsStore } from './settings';
import { browserStorage } from './storage';

export interface Game {
	ctx: GameContext;
	loop: FixedLoop;
	systems: GameSystem[];
	dispose(): void;
}

/** Boot core, init every system in list order, then start the loop. */
export async function createGame(
	container: HTMLElement,
	overlay: HTMLElement,
	options: GameOptions,
	systems: GameSystem[],
): Promise<Game> {
	const storage = browserStorage();
	const bus = new EventBus<GameEvents>();
	const time = new GameTime(60);
	bus.clock = () => Math.round(time.elapsed * 1000);

	const settings = new SettingsStore(storage, bus);
	const kingdom = new KingdomStore(storage, bus, options.kingdom, options.seed);
	// Belt and braces: parseOptions already drops fresh outside dev and e2e builds.
	if (options.fresh && TEST_FLAGS_ENABLED) kingdom.reset(options.seed);

	const input = new Input(settings.get().bindings, bus);
	const render = createRenderSetup(container, options.renderer === 'webgl', options.air);
	input.attach(window, render.renderer?.domElement);
	const physics = await createPhysics();

	const ctx: GameContext = {
		scene: render.scene,
		camera: render.camera,
		renderer: render.renderer,
		shaders: render.renderer && new CompileAhead(render.renderer, render.scene, render.camera),
		physics,
		bus,
		kingdom,
		run: newRunState(0, 0),
		input,
		settings,
		time,
		entities: new Entities(),
		rng: new Rng(options.seed),
		options,
		debug: new Debug(),
		overlay,
	};

	// Core subscribes before systems so its handlers run first.
	let runsThisSession = 0;
	bus.on('run:started', ({ runId }) => {
		runsThisSession++;
		Object.assign(ctx.run, newRunState(runsThisSession, time.elapsed * 1000), { runId });
	});
	const applySettings = () => {
		const s = settings.get();
		time.speed = s.gameSpeed;
		input.setBindings(s.bindings);
		overlay.style.setProperty('--text-scale', String(s.textScale));
		document.documentElement.dataset.colourSafe = String(s.colourSafe);
	};
	bus.on('settings:changed', applySettings);
	applySettings();

	for (const system of systems) await system.init(ctx);
	// After init, so the system that shows the notice is listening. The check covers a save stored during boot.
	const stopStaleWatch = watchForNewerSave(kingdom, window);
	kingdom.checkStale();
	const setPieces = createSetPieces(ctx);

	// Hand-stepped frames skip the GL draw: the next animation frame draws the result anyway, and hundreds of
	// queued software-GL draws from one test stalled the next test's page load in the shared GPU process.
	let draw = true;
	// Behind the title there is no run yet, so nothing is simulated until it goes.
	let titled = options.title;
	input.keepsTab = !titled;
	bus.on('title:closed', () => {
		titled = false;
		input.keepsTab = true;
	});
	const quality = createQuality(ctx, render.setQuality);
	const loop = new FixedLoop(time, {
		beginFrame: (realDtMs, nowMs) => {
			input.poll(realDtMs / 1000, nowMs);
			// Hand-stepped test frames don't draw, so they say nothing about the frame rate. Nor do the title's: it
			// draws another scene, and would use up the frames the governor lets the first room settle in.
			if (draw && !titled) quality?.frame(realDtMs);
		},
		step: (dt) => {
			if (titled) return input.nextStep();
			for (const system of systems) system.update?.(dt);
			physics.world.timestep = dt;
			physics.world.step();
			input.nextStep();
		},
		render: (alpha, realDt) => {
			for (const system of systems) system.frame?.(alpha, realDt);
			if (draw && !systems.some((system) => system.draw?.(realDt)) && !setPieces?.render()) {
				render.draw(realDt);
				for (const system of systems) system.overdraw?.();
			}
		},
	});

	installCoreDebug(ctx, loop);
	// The picture a player sees, light and screen passes included, drawn at once: for specs that read pixels.
	ctx.debug.action('drawFrame', (() => render.draw(0)) as never);
	ctx.debug.install(window as unknown as Record<string, unknown>, {
		ctx,
		bus,
		/** Advance N fixed steps synchronously, for deterministic tests. */
		step: (n = 1) => {
			draw = false;
			try {
				loop.stepN(n);
			} finally {
				draw = true;
			}
		},
		emit: <K extends keyof GameEvents>(type: K, payload: GameEvents[K]) => bus.emit(type, payload),
		press: (action: Parameters<Input['inject']>[0], down = true) => input.inject(action, down),
		move: (x: number, y: number) => input.injectMove(x === 0 && y === 0 ? null : { x, y }),
	});

	loop.start();
	bus.emit('game:ready', { seed: options.seed });

	return {
		ctx,
		loop,
		systems,
		dispose() {
			loop.stop();
			stopStaleWatch();
			setPieces?.dispose();
			for (const system of [...systems].reverse()) system.dispose?.();
			input.dispose();
			bus.clear();
			physics.world.free();
			render.renderer?.dispose();
		},
	};
}

/**
 * The quality step (#460): hold 60 fps on a phone by lowering the pixel ratio, the atmosphere, then the shadows, while frames
 * run long. A desktop steps down only when frames are really long, and earns its sharpest step in a calm moment. Null without a renderer.
 */
function createQuality(ctx: GameContext, apply: (pixelRatio: number, shadows: boolean, air: AirLevel, atOnce: boolean) => void): { frame(ms: number): void } | null {
	if (!ctx.renderer) return null;
	const phone = bootDevice((query) => window.matchMedia(query).matches) === 'touch';
	const governor = new QualityGovernor(window.devicePixelRatio || 1, phone ? PHONE_TUNING : DESKTOP_TUNING, phone);
	const set = (level: number, atOnce = false) => {
		governor.level = Math.max(0, Math.min(QUALITY_LEVELS.length - 1, Math.round(level)));
		const { shadows, air } = governor.current;
		apply(governor.pixelRatio(), shadows, air, atOnce);
		ctx.bus.emit('quality:changed', { level: governor.level, pixelRatio: governor.pixelRatio(), shadows, frameMs: governor.snapshot().frameMs });
	};
	let framesSeen = 0;
	const calm = watchCalm(ctx.bus, ctx.entities, ctx.options.skipIntro);
	ctx.debug.expose('quality', () => ({ ...governor.snapshot(), framesSeen, calm: calm() }));
	ctx.debug.action('setQuality', ((level: number, fade = false) => set(level, !fade)) as never);
	const pinned = ctx.options.quality;
	if (pinned !== 'auto') {
		governor.level = 0;
		if (pinned !== 0) set(pinned, true);
		return null;
	}
	if (governor.level !== 0) set(governor.level, true);
	// At once: the picture is dark on the way through a door.
	ctx.bus.on('room:entered', () => void (governor.enterRoom() && set(governor.level, true)));
	return {
		frame(ms) {
			framesSeen++;
			if (governor.frame(ms, calm())) set(governor.level);
		},
	};
}

function installCoreDebug(ctx: GameContext, loop: FixedLoop): void {
	const { debug } = ctx;
	debug.expose('ready', () => true);
	debug.expose('seed', () => ctx.options.seed);
	debug.expose('tick', () => loop.time.tick);
	debug.expose('currentRoom', () => ctx.entities.currentRoomId);
	debug.expose('generation', () => ctx.kingdom.get().generation);
	debug.expose('heir', () => ctx.kingdom.get().heir.name);
	debug.expose('playerPosition', () => {
		const p = ctx.entities.player?.position;
		return p ? { x: p.x, y: p.y, z: p.z } : null;
	});
	debug.expose('pouch', () => ctx.run.pouch);
	debug.expose('hearts', () => ({ hearts: ctx.run.hearts, max: ctx.run.maxHearts }));
	debug.expose('bank', () => ctx.kingdom.get().bank);
	debug.expose('settings', () => ctx.settings.get());
	debug.expose('kingdom', () => ctx.kingdom.toJSON());
	debug.expose('staleSave', () => ctx.kingdom.isStale());
	debug.expose('run', () => ({ ...ctx.run }));
	debug.expose('events', () => ctx.bus.log.map((e) => e.type));
	debug.expose('renderer', () => (ctx.renderer ? 'webgl' : 'none'));
}
