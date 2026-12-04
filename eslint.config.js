import path from 'node:path';
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const SYSTEMS_DIR = path.resolve('src/systems');
const ART_DIR = path.resolve('src/art');
const CORE_DIR = path.resolve('src/core');

/** Folders inside a system that other systems may import (shared data contracts). */
const PUBLIC_PATHS = [path.join(SYSTEMS_DIR, 'world', 'rooms')];

const systemOf = (file) => {
	const rel = path.relative(SYSTEMS_DIR, file);
	if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
	const [first, second] = rel.split(path.sep);
	return second === undefined ? null : first;
};

/**
 * Systems talk through core (events, ctx, registry), never by importing each
 * other. This keeps ten parallel branches from coupling. world/rooms is the
 * one published data module; src/art sits outside systems and is open to all.
 */
const noCrossSystemImports = {
	meta: { type: 'problem', schema: [] },
	create(context) {
		const file = context.filename;
		const own = systemOf(file);
		if (!own) return {};
		const check = (node) => {
			const spec = node.source?.value;
			if (typeof spec !== 'string' || !spec.startsWith('.')) return;
			const target = path.resolve(path.dirname(file), spec);
			const other = systemOf(target) ?? (path.dirname(target) === SYSTEMS_DIR ? path.basename(target) : null);
			if (!other || other === own) return;
			if (PUBLIC_PATHS.some((p) => target === p || target.startsWith(p + path.sep))) return;
			context.report({
				node: node.source,
				message: `systems/${own} must not import systems/${other}. Use ctx, events or the entity registry (see docs/ARCHITECTURE.md).`,
			});
		};
		return { ImportDeclaration: check, ExportNamedDeclaration: check, ExportAllDeclaration: check, ImportExpression: check };
	},
};

/**
 * src/art is a shared library any system may import (`@art/...`), so it must
 * not depend on any system: it imports only `three` and core.
 */
const artImports = {
	meta: { type: 'problem', schema: [] },
	create(context) {
		const file = context.filename;
		const within = (target, dir) => target === dir || target.startsWith(dir + path.sep);
		const check = (node) => {
			const spec = node.source?.value;
			if (typeof spec !== 'string') return;
			if (spec === 'three' || spec.startsWith('three/') || spec.startsWith('@core/') || spec.startsWith('@art/')) return;
			if (spec.startsWith('.')) {
				const target = path.resolve(path.dirname(file), spec);
				if (within(target, ART_DIR) || within(target, CORE_DIR)) return;
			}
			context.report({
				node: node.source,
				message: `src/art may import only three and @core, not ${spec}. Systems import art, never the other way (see src/art/README.md).`,
			});
		};
		return { ImportDeclaration: check, ExportNamedDeclaration: check, ExportAllDeclaration: check, ImportExpression: check };
	},
};

export default tseslint.config(
	{ ignores: ['dist', 'dist-e2e', 'node_modules', 'test-results', 'playwright-report', 'art-spike'] },
	js.configs.recommended,
	...tseslint.configs.recommended,
	{
		languageOptions: { globals: { ...globals.browser, ...globals.node } },
		plugins: { ana: { rules: { 'no-cross-system-imports': noCrossSystemImports, 'art-imports': artImports } } },
		rules: {
			'@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
			'@typescript-eslint/consistent-type-imports': 'error',
			'@typescript-eslint/no-non-null-assertion': 'off',
		},
	},
	{
		files: ['src/systems/**/*.ts'],
		ignores: ['src/systems/index.ts'],
		rules: { 'ana/no-cross-system-imports': 'error' },
	},
	{
		// The gamepad stub rides on game.ts's `test` (#456): a spec on Playwright's own, or a context made by hand, skips it.
		files: ['e2e/**/*.ts'],
		ignores: ['e2e/game.ts'],
		rules: {
			'@typescript-eslint/no-restricted-imports': [
				'error',
				{ paths: [{ name: '@playwright/test', allowTypeImports: true, message: "Import test and expect from './game', which hides the desk's gamepads from every page." }] },
			],
			'no-restricted-syntax': [
				'error',
				{
					selector: "CallExpression[callee.object.name='browser'][callee.property.name=/^(newContext|newPage)$/]",
					message: "Use the test's own context; a context made by hand needs hideGamepads(context) from './game'.",
				},
				{ selector: "CallExpression[callee.property.name=/^(launch|launchPersistentContext)$/]", message: "Use the test's own browser and context; a browser launched by hand skips the gamepad stub." },
			],
		},
	},
	{
		files: ['src/art/**/*.ts'],
		// Tests may import vitest; the library itself stays three and @core only.
		ignores: ['src/art/**/*.test.ts'],
		rules: { 'ana/art-imports': 'error' },
	},
);
