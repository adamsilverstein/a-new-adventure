import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../..', import.meta.url));
const FONTS = fileURLToPath(new URL('./fonts/', import.meta.url));

/** The tables WOFF2 names by number; only cmap's place in the list matters here. */
const CMAP = 0;
const GLYF = 10;
const LOCA = 11;

/** Every code point a WOFF2 file's character map holds. Reads only what our own subsets use: one Unicode format 4 table. */
function codePoints(file: string): Set<number> {
	const woff = readFileSync(file);
	expect(woff.toString('latin1', 0, 4)).toBe('wOF2');
	let at = 48;
	const base128 = () => {
		let n = 0;
		for (;;) {
			const b = woff[at++]!;
			n = n * 128 + (b & 127);
			if (!(b & 128)) return n;
		}
	};
	let offset = 0;
	let cmap: { from: number; length: number } | null = null;
	for (let i = 0; i < woff.readUInt16BE(12); i++) {
		const flags = woff[at++]!;
		const tag = flags & 63;
		if (tag === 63) at += 4;
		const original = base128();
		const outline = tag === GLYF || tag === LOCA;
		// glyf and loca are transformed at version 0, every other table at any version but 0.
		const length = outline === (flags >> 6 === 0) ? base128() : original;
		if (tag === CMAP) cmap = { from: offset, length };
		offset += length;
	}
	const data = brotliDecompressSync(woff.subarray(at, at + woff.readUInt32BE(20)));
	const table = data.subarray(cmap!.from, cmap!.from + cmap!.length);
	const found = new Set<number>();
	for (let i = 0; i < table.readUInt16BE(2); i++) {
		const sub = table.subarray(table.readUInt32BE(4 + i * 8 + 4));
		if (sub.readUInt16BE(0) !== 4) continue;
		const segments = sub.readUInt16BE(6) / 2;
		for (let s = 0; s < segments; s++) {
			const end = sub.readUInt16BE(14 + s * 2);
			const start = sub.readUInt16BE(16 + (segments + s) * 2);
			for (let c = start; c <= end && c !== 0xffff; c++) found.add(c);
		}
	}
	return found;
}

/** Every character in a string or template of the game's source, and in `content` in its stylesheets. */
function charactersUsed(): Map<string, string> {
	const used = new Map<string, string>();
	const note = (text: string, file: string) => {
		for (const ch of text) if (ch >= ' ' && !used.has(ch)) used.set(ch, file);
	};
	for (const name of readdirSync(SRC, { recursive: true, encoding: 'utf8' })) {
		const file = join(SRC, name);
		if (name.endsWith('.css')) {
			for (const m of readFileSync(file, 'utf8').matchAll(/content:\s*'([^']*)'/g)) note(m[1]!.replace(/\\([0-9a-f]{2,6})\s?/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16))), name);
		}
		if (!name.endsWith('.ts') || name.endsWith('.test.ts')) continue;
		const visit = (node: ts.Node): void => {
			if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) note(node.text, name);
			ts.forEachChild(node, visit);
		};
		visit(ts.createSourceFile(name, readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022));
	}
	return used;
}

describe('interface fonts', () => {
	const files = readdirSync(FONTS).filter((f) => f.endsWith('.woff2'));

	it('hold every character the game writes', () => {
		const used = charactersUsed();
		expect(used.size).toBeGreaterThan(80);
		for (const file of files) {
			const has = codePoints(join(FONTS, file));
			const missing = [...used].filter(([ch]) => !has.has(ch.codePointAt(0)!)).map(([ch, where]) => `${ch} (${where})`);
			expect(missing, file).toEqual([]);
		}
	});

	it('come to no more than 60 KB', () => {
		const bytes = files.reduce((sum, f) => sum + readFileSync(join(FONTS, f)).length, 0);
		expect(bytes).toBeLessThanOrEqual(60_000);
	});
});
