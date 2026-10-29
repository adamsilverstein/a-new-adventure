/**
 * The `window.__game` debug hook Playwright reads. Core exposes the basics;
 * systems add their own fields with `ctx.debug.expose('name', () => value)`
 * instead of editing this file. Values must be JSON-serialisable.
 */
export class Debug {
	private getters = new Map<string, () => unknown>();
	private actions = new Map<string, (...args: never[]) => unknown>();

	expose(name: string, getter: () => unknown): void {
		this.getters.set(name, getter);
	}

	/** Register a callable for tests, e.g. `__game.do('teleport', 'cellar')`. */
	action(name: string, fn: (...args: never[]) => unknown): void {
		this.actions.set(name, fn);
	}

	/** Snapshot of every exposed value. */
	snapshot(): Record<string, unknown> {
		const out: Record<string, unknown> = {};
		for (const [name, get] of this.getters) {
			try {
				out[name] = get();
			} catch (err) {
				out[name] = { error: String(err) };
			}
		}
		return out;
	}

	/** Install on `window.__game`. Exposed values are live getters, even ones added after install. */
	install(target: Record<string, unknown>, extras: Record<string, unknown>): void {
		const base: Record<string, unknown> = {
			...extras,
			state: () => this.snapshot(),
			do: (name: string, ...args: unknown[]) => {
				const fn = this.actions.get(name);
				if (!fn) throw new Error(`Unknown debug action: ${name}. Known: ${[...this.actions.keys()].join(', ')}`);
				return (fn as (...a: unknown[]) => unknown)(...args);
			},
		};
		target.__game = new Proxy(base, {
			get: (obj, prop) => {
				if (typeof prop === 'string' && this.getters.has(prop)) return this.getters.get(prop)?.();
				return obj[prop as string];
			},
			has: (obj, prop) => (typeof prop === 'string' && this.getters.has(prop)) || prop in obj,
		});
	}
}
