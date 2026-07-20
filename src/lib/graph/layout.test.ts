import { describe, expect, it } from 'vitest';
import { layoutNodeLabel, nodeRadius, nodeShape } from './layout';
import type { GraphNode } from './types';

describe('node label layout', () => {
	it('grows a diamond to the smallest radius that shows its complete label', () => {
		const node: GraphNode = {
			id: 'too-many-ideas',
			label: 'too many ideas',
			type: 'risk',
			importance: 6,
			confidence: 0.76
		};
		const shape = nodeShape(node);
		const radius = nodeRadius(node);
		const layout = layoutNodeLabel(node.label, radius, shape);

		expect(layout.truncated).toBe(false);
		expect(layout.lines.join(' ')).toBe(node.label);
		expect(layoutNodeLabel(node.label, 46, shape).truncated).toBe(true);
	});
});
