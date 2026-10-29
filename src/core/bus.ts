import type { GameEvents } from './events';

type Handler<T> = (payload: T) => void;
type AnyHandler<E> = <K extends keyof E>(type: K, payload: E[K]) => void;

export interface LoggedEvent {
	type: string;
	payload: unknown;
	/** Game-clock milliseconds when emitted. */
	t: number;
}

/**
 * Synchronous, typed pub/sub. Handlers run in subscription order, which is the
 * order systems are listed in src/systems/index.ts.
 */
export class EventBus<E extends object = GameEvents> {
	private handlers = new Map<keyof E, Set<Handler<never>>>();
	private anyHandlers = new Set<AnyHandler<E>>();
	/** Recent events, newest last, for the debug hook and tests. */
	readonly log: LoggedEvent[] = [];
	logLimit = 200;
	clock: () => number = () => 0;

	on<K extends keyof E>(type: K, handler: Handler<E[K]>): () => void {
		let set = this.handlers.get(type);
		if (!set) {
			set = new Set();
			this.handlers.set(type, set);
		}
		set.add(handler as Handler<never>);
		return () => set.delete(handler as Handler<never>);
	}

	once<K extends keyof E>(type: K, handler: Handler<E[K]>): () => void {
		const off = this.on(type, (payload) => {
			off();
			handler(payload);
		});
		return off;
	}

	/** Subscribe to every event. Used by telemetry and the debug log. */
	onAny(handler: AnyHandler<E>): () => void {
		this.anyHandlers.add(handler);
		return () => this.anyHandlers.delete(handler);
	}

	emit<K extends keyof E>(type: K, payload: E[K]): void {
		this.log.push({ type: String(type), payload, t: this.clock() });
		if (this.log.length > this.logLimit) this.log.shift();
		const set = this.handlers.get(type);
		if (set) {
			for (const handler of [...set]) (handler as Handler<E[K]>)(payload);
		}
		for (const handler of [...this.anyHandlers]) handler(type, payload);
	}

	clear(): void {
		this.handlers.clear();
		this.anyHandlers.clear();
	}
}
