import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cueDef } from './cues';

const SYSTEMS = join(__dirname, '..');

function sources(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return sources(path);
		return name.endsWith('.ts') && !name.endsWith('.test.ts') ? [path] : [];
	});
}

const literals = (text: string) => [...text.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]!);
/** Cue ids in a `cue:` expression, leaving out the operands of comparisons (`attack === 'charge' ? ...`). */
const cueLiterals = (expr: string) => literals(expr.replace(/[!=]==\s*'[^']*'|'[^']*'\s*[!=]==/g, ''));

/**
 * Every cue id the game can ask for, with where it comes from: string
 * literals in each `fx:sound` emit's `cue:` expression, juice/'s `SoundId`
 * union (juice emits `cue: id` from its recipes), and audio/'s own triggers.
 */
function emittedCues(): { cue: string; from: string }[] {
	const out: { cue: string; from: string }[] = [];
	const dynamic: string[] = [];
	for (const file of sources(SYSTEMS)) {
		const text = readFileSync(file, 'utf8');
		const from = relative(SYSTEMS, file);
		for (const m of text.matchAll(/emit\(\s*'fx:sound',\s*\{([^}]*)\}/g)) {
			// `cue: <expr>`, or the shorthand `{ cue, ... }`, which can only be computed.
			const expr = /\bcue\s*:\s*([^,}]+)/.exec(m[1]!)?.[1] ?? (/\bcue\b/.test(m[1]!) ? 'cue' : null);
			if (expr === null) {
				dynamic.push(`${from}: fx:sound with no cue`);
				continue;
			}
			const found = cueLiterals(expr);
			if (found.length) found.forEach((cue) => out.push({ cue, from }));
			else dynamic.push(`${from}: cue: ${expr.trim()}`);
		}
	}
	// juice/ emits `cue: id`, typed as SoundId; every member is a cue it may send.
	const recipes = readFileSync(join(SYSTEMS, 'juice/recipes.ts'), 'utf8');
	const union = /export type SoundId =([^;]+);/.exec(recipes)?.[1] ?? '';
	literals(union).forEach((cue) => out.push({ cue, from: 'juice/recipes.ts SoundId' }));
	// Only juice's typed id is allowed to be dynamic, so a new computed cue can't slip past this test.
	expect(dynamic).toEqual(['juice/index.ts: cue: id']);
	const triggers = readFileSync(join(SYSTEMS, 'audio/triggers.ts'), 'utf8');
	for (const m of triggers.matchAll(/play\('([a-z0-9-]+)'/g)) out.push({ cue: m[1]!, from: 'audio/triggers.ts' });
	for (const m of triggers.matchAll(/TELLS[^=]*=\s*\{([^}]+)\}/g)) literals(m[1]!).filter((c) => c.includes('-')).forEach((cue) => out.push({ cue, from: 'audio/triggers.ts TELLS' }));
	for (const m of triggers.matchAll(/SURFACES[^=]*=\s*\{([^}]+)\}/g)) literals(m[1]!).filter((c) => c.includes('-')).forEach((cue) => out.push({ cue, from: 'audio/triggers.ts SURFACES' }));
	return out;
}

describe('cue catalogue', () => {
	it('has every cue any system asks for', () => {
		const cues = emittedCues();
		expect(cues.length).toBeGreaterThan(20);
		const missing = cues.filter(({ cue }) => !cueDef(cue)).map(({ cue, from }) => `${cue} (${from})`);
		expect(missing).toEqual([]);
	});

	it('covers the guardian and seal cues QA found missing (H4)', () => {
		const ids = new Set(emittedCues().map((c) => c.cue));
		for (const cue of ['guardian-paw', 'guardian-snort', 'guardian-crash', 'guardian-kneel', 'guardian-fall', 'seal-crack', 'seal-break', 'swarm-buzz', 'ui-move']) {
			expect(ids.has(cue), `${cue} is emitted`).toBe(true);
			expect(cueDef(cue), `${cue} is in the catalogue`).toBeDefined();
		}
	});

	it('has every troll cue the M3 brief lists (#283)', () => {
		const troll = ['troll-heave', 'troll-slam', 'troll-grunt', 'troll-snort', 'troll-stuck', 'troll-sit', 'troll-fall', 'troll-laugh', 'toll-coins', 'plank-break', 'river-seal-crack'];
		for (const cue of troll) expect(cueDef(cue), `${cue} is in the catalogue`).toBeDefined();
		// The ones guardian/ already sends; the laugh and the toll wait on their emitters.
		const ids = new Set(emittedCues().map((c) => c.cue));
		for (const cue of ['troll-heave', 'troll-slam', 'troll-grunt', 'troll-snort', 'troll-stuck', 'troll-sit', 'troll-fall', 'plank-break', 'river-seal-crack']) expect(ids.has(cue), `${cue} is emitted`).toBe(true);
	});

	it('has the last missing cues (#258), each with an emitter', () => {
		const ids = new Set(emittedCues().map((c) => c.cue));
		for (const cue of ['item-found', 'continue', 'step-earth', 'step-leaf', 'step-gravel', 'step-stone']) {
			expect(cueDef(cue), `${cue} is in the catalogue`).toBeDefined();
			expect(ids.has(cue), `${cue} is emitted`).toBe(true);
		}
	});
});
