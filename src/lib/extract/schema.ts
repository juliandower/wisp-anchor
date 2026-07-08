import { z } from 'zod';
import { normalizeGraph } from '$lib/graph/mutator';
import type { GraphState } from '$lib/graph/types';

export const graphNodeSchema = z.object({
	id: z.string().min(1).optional(),
	label: z.string().min(1),
	type: z
		.enum(['idea', 'feeling', 'task', 'risk', 'person', 'place', 'question', 'constraint'])
		.default('idea'),
	importance: z.coerce.number().min(1).max(10).default(5),
	confidence: z.coerce.number().min(0).max(1).default(0.7)
});

export const graphEdgeSchema = z.object({
	id: z.string().min(1).optional(),
	source: z.string().min(1),
	target: z.string().min(1),
	relation: z.string().min(1).default('relates to'),
	strength: z.coerce.number().min(0).max(1).default(0.5)
});

export const extractedGraphSchema = z.object({
	nodes: z.array(graphNodeSchema).min(1).max(18),
	edges: z.array(graphEdgeSchema).max(36)
});

export type ExtractedGraph = z.infer<typeof extractedGraphSchema>;

export function graphFromExtraction(payload: unknown, transcript: string): GraphState {
	const parsed = extractedGraphSchema.parse(payload);
	const idByLabel = new Map<string, string>();

	const nodes = parsed.nodes.map((node) => {
		const id =
			node.id ||
			node.label
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-|-$/g, '');
		idByLabel.set(node.label.toLowerCase(), id);
		idByLabel.set(id.toLowerCase(), id);
		return { ...node, id };
	});

	const edges = parsed.edges.map((edge) => ({
		...edge,
		id:
			edge.id ||
			`${resolveEndpoint(edge.source, idByLabel)}->${resolveEndpoint(edge.target, idByLabel)}:${edge.relation
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')}`,
		source: resolveEndpoint(edge.source, idByLabel),
		target: resolveEndpoint(edge.target, idByLabel)
	}));

	return normalizeGraph({
		nodes,
		edges,
		transcript,
		updatedAt: Date.now()
	});
}

function resolveEndpoint(endpoint: string, idByLabel: Map<string, string>) {
	return idByLabel.get(endpoint.toLowerCase()) ?? endpoint;
}
