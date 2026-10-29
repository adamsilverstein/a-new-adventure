import path from 'node:path';
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const SYSTEMS_DIR = path.resolve('src/systems');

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
 * one published data module.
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

export default tseslint.config(
	{ ignores: ['dist', 'dist-e2e', 'node_modules', 'test-results', 'playwright-report', 'art-spike'] },
	js.configs.recommended,
	...tseslint.configs.recommended,
	{
		languageOptions: { globals: { ...globals.browser, ...globals.node } },
		plugins: { ana: { rules: { 'no-cross-system-imports': noCrossSystemImports } } },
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
);
