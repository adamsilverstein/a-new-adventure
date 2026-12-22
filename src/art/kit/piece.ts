import { Group } from 'three';
import type { Parts } from './parts';

/** The usual kit piece: a group holding everything collected so far as one mesh, `<name>:mesh`. */
export function piece(name: string, parts: Parts): Group {
	const g = new Group();
	g.name = name;
	g.add(parts.build(`${name}:mesh`));
	return g;
}
