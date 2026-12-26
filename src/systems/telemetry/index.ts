import type { GameContext, GameSystem } from '@core/context';
import { dangerLevel } from '@core/danger';
import { browserStorage, type KeyValueStorage } from '@core/storage';
import { registerStrings, t } from '@core/strings';
import { ROOMS } from '../world/rooms';
import { copyExport, downloadExport } from './export';
import { TelemetryRecorder } from './recorder';
import { buildExport, perchedCasters, riverRoute } from './report';
import type { SessionRecord, TelemetryExport } from './schema';
import { clearSessions, loadSessions, saveSessions } from './store';
import { tellSpots } from './tells';

export type { TelemetryExport } from './schema';

/** Autosave at most this often while something changed. */
const SAVE_EVERY_MS = 2000;
const TOAST_MS = 2500;

/** F8 downloads the export, Shift+F8 copies it. Works in the release build so playtesters can send it. */
const EXPORT_KEY = 'F8';

registerStrings({
	'telemetry.downloaded': 'Telemetry saved as {file}',
	'telemetry.copied': 'Telemetry copied to the clipboard',
	'telemetry.copyFailed': 'Could not copy telemetry; press F8 to download it instead',
});

function newSessionId(): string {
	const c = globalThis.crypto;
	return c?.randomUUID ? c.randomUUID() : `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * telemetry/ (#9): per-run records for the M1 playtest gate, kept in
 * localStorage (`ana:telemetry`) and exported as JSON. Nothing leaves the
 * browser unless the player downloads or copies it.
 */
export function createTelemetrySystem(storage: KeyValueStorage = browserStorage()): GameSystem {
	let ctx: GameContext;
	let recorder: TelemetryRecorder;
	let past: SessionRecord[] = [];
	let lastSave = 0;
	let toast: HTMLElement | null = null;
	let toastTimer: ReturnType<typeof setTimeout> | undefined;
	const cleanups: (() => void)[] = [];

	const save = () => {
		recorder.touch();
		past = saveSessions(storage, past, recorder.session).slice(0, -1);
		recorder.dirty = false;
		lastSave = performance.now();
	};

	const snapshot = (): TelemetryExport => {
		recorder.touch();
		return buildExport([...past, recorder.session], new Date().toISOString());
	};

	const notify = (text: string) => {
		if (!toast) {
			toast = document.createElement('div');
			toast.className = 'telemetry-toast';
			toast.setAttribute('role', 'status');
			Object.assign(toast.style, {
				position: 'absolute',
				left: '50%',
				bottom: '1.5em',
				transform: 'translateX(-50%)',
				padding: '0.4em 0.8em',
				background: 'rgba(0, 0, 0, 0.75)',
				color: '#fff',
				font: '0.9em/1.3 var(--ui-text, system-ui, sans-serif)',
				borderRadius: '0.3em',
				pointerEvents: 'none',
			});
			ctx.overlay.append(toast);
		}
		toast.textContent = text;
		toast.hidden = false;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			if (toast) toast.hidden = true;
		}, TOAST_MS);
	};

	const exportDownload = (): string => {
		save();
		const file = downloadExport(snapshot());
		notify(t('telemetry.downloaded', { file }));
		return file;
	};

	const exportClipboard = async (): Promise<boolean> => {
		save();
		const ok = await copyExport(snapshot());
		notify(t(ok ? 'telemetry.copied' : 'telemetry.copyFailed'));
		return ok;
	};

	return {
		id: 'telemetry',
		init(c) {
			ctx = c;
			past = loadSessions(storage);
			const save0 = c.kingdom.get();
			recorder = new TelemetryRecorder(
				c.bus,
				{
					pouch: () => c.run.pouch,
					dashing: () => c.entities.player?.dashing ?? false,
					bankHere: () => {
						const room = c.entities.currentRoomId;
						return c.entities.interactables.all().some((i) => i.roomId === room && i.id.endsWith(':bank'));
					},
					moving: () => {
						const m = c.input.move();
						return Math.hypot(m.x, m.y) > 0.2;
					},
					enemyKind: (id) => {
						const d = c.entities.damageables.get(id);
						return d?.kind === 'enemy' ? d.subkind : undefined;
					},
					changedRooms: (generation) =>
						Object.entries(c.kingdom.get().rooms)
							.filter(([, r]) => r.changedInGeneration === generation && r.stateId !== 'base')
							.map(([id]) => id),
					doorCount: (roomId) => ROOMS[roomId]?.doors.length ?? 0,
					hearts: () => ({ hearts: c.run.hearts, max: c.run.maxHearts }),
					route: riverRoute,
					perchedCasters,
					riverTurn: (generation) => c.kingdom.get().regionEvents.find((e) => e.area === 'river' && e.generation === generation) ?? null,
					danger: () => dangerLevel(c.kingdom.get()),
					tells: () => {
						const def = ROOMS[c.entities.currentRoomId ?? ''];
						return def ? tellSpots(def, ROOMS, (id) => c.kingdom.get().rooms[id]?.stateId ?? 'base') : [];
					},
				},
				{ now: () => performance.now(), iso: () => new Date().toISOString() },
				{ sessionId: newSessionId(), kingdomId: save0.kingdomId, seed: save0.seed, devicePixelRatio: window.devicePixelRatio || 1 },
			);

			c.bus.on('telemetry:export', ({ format }) => {
				if (format === 'clipboard') void exportClipboard();
				else exportDownload();
			});

			const onKey = (e: KeyboardEvent) => {
				if (e.code !== EXPORT_KEY || e.repeat) return;
				e.preventDefault();
				if (e.shiftKey) void exportClipboard();
				else exportDownload();
			};
			const onVisibility = () => {
				if (document.visibilityState === 'hidden') {
					recorder.pause('hidden');
					save();
				} else {
					recorder.resume('hidden');
				}
			};
			const onPageHide = () => {
				recorder.abandon();
				save();
			};
			window.addEventListener('keydown', onKey);
			document.addEventListener('visibilitychange', onVisibility);
			window.addEventListener('pagehide', onPageHide);
			cleanups.push(
				() => window.removeEventListener('keydown', onKey),
				() => document.removeEventListener('visibilitychange', onVisibility),
				() => window.removeEventListener('pagehide', onPageHide),
			);
			if (document.visibilityState === 'hidden') recorder.pause('hidden');

			c.debug.expose('telemetry', snapshot);
			c.debug.action('exportTelemetry', exportDownload);
			c.debug.action('copyTelemetry', exportClipboard);
			c.debug.action('saveTelemetry', save);
			c.debug.action('clearTelemetry', () => {
				clearSessions(storage);
				past = [];
			});
		},
		update() {
			recorder.step(ctx.entities.player?.position ?? null);
		},
		frame() {
			if (recorder.dirty && performance.now() - lastSave > SAVE_EVERY_MS) save();
		},
		dispose() {
			save();
			recorder.dispose();
			for (const off of cleanups) off();
			clearTimeout(toastTimer);
			toast?.remove();
		},
	};
}
