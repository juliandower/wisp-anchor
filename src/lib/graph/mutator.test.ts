import { describe, expect, it } from 'vitest';
import { applyCommand, seedGraph } from './mutator';

describe('graph mutator commands', () => {
	it('makes a matching node central', () => {
		const graph = seedGraph();
		const result = applyCommand(graph, 'make deadline central');
		const node = graph.nodes.find((candidate) => candidate.label.includes('deadline'));

		expect(result).toContain('central');
		expect(node?.importance).toBe(10);
		expect(node?.fx).toBe(640);
	});

	it('connects two existing nodes', () => {
		const graph = seedGraph();
		const result = applyCommand(graph, 'connect prototype to clear story as explains');

		expect(result).toContain('Connected');
		expect(graph.edges.some((edge) => edge.relation === 'explains')).toBe(true);
	});
});
