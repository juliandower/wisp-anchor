import type { GraphEdge, GraphNode, GraphSnapshot, GraphState, NodeType } from './types';

const nodeTypes: NodeType[] = [
	'idea',
	'feeling',
	'task',
	'risk',
	'person',
	'place',
	'question',
	'constraint'
];

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function slugify(value: string) {
	return value
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
		.slice(0, 60);
}

export function cloneGraph(graph: GraphState): GraphState {
	return {
		nodes: graph.nodes.map((node) => ({ ...node })),
		edges: graph.edges.map((edge) => ({ ...edge })),
		transcript: graph.transcript,
		updatedAt: graph.updatedAt
	};
}

export function pushSnapshot(snapshots: GraphSnapshot[], graph: GraphState, reason: string) {
	snapshots.push({
		reason,
		graph: cloneGraph(graph),
		createdAt: Date.now()
	});

	if (snapshots.length > 40) snapshots.shift();
}

export function restoreSnapshot(graph: GraphState, snapshot: GraphSnapshot) {
	replaceGraph(graph, snapshot.graph);
}

export function replaceGraph(target: GraphState, incoming: GraphState) {
	const normalized = normalizeGraph(incoming);
	target.nodes.splice(0, target.nodes.length, ...normalized.nodes);
	target.edges.splice(0, target.edges.length, ...normalized.edges);
	target.transcript = normalized.transcript;
	target.updatedAt = Date.now();
}

export function normalizeGraph(graph: GraphState): GraphState {
	const seen = new Set<string>();
	const nodes = graph.nodes.map(normalizeNode).filter((node) => {
		if (seen.has(node.id)) return false;
		seen.add(node.id);
		return true;
	});

	const nodeIds = new Set(nodes.map((node) => node.id));
	const edges = graph.edges
		.map((edge) => ({
			...edge,
			id: edge.id || `${edge.source}->${edge.target}:${slugify(edge.relation || 'related')}`,
			relation: edge.relation || 'relates to',
			strength: clamp(Number(edge.strength) || 0.45, 0, 1)
		}))
		.filter(
			(edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target) && edge.source !== edge.target
		);

	return {
		nodes,
		edges,
		transcript: graph.transcript ?? '',
		updatedAt: graph.updatedAt || Date.now()
	};
}

export function seedGraph(): GraphState {
	return normalizeGraph({
		transcript:
			'I keep circling the product deadline. The prototype feels promising, but the risk is that the team is carrying too many half-finished ideas. The useful move is to make the demo smaller and protect one clear story.',
		updatedAt: Date.now(),
		nodes: [
			{
				id: 'product-deadline',
				label: 'product deadline',
				type: 'task',
				importance: 8,
				confidence: 0.92
			},
			{
				id: 'prototype',
				label: 'prototype',
				type: 'idea',
				importance: 7,
				confidence: 0.84
			},
			{
				id: 'too-many-ideas',
				label: 'too many ideas',
				type: 'risk',
				importance: 6,
				confidence: 0.76
			},
			{
				id: 'smaller-demo',
				label: 'smaller demo',
				type: 'task',
				importance: 9,
				confidence: 0.88
			},
			{
				id: 'clear-story',
				label: 'clear story',
				type: 'idea',
				importance: 8,
				confidence: 0.8
			}
		],
		edges: [
			{
				id: 'product-deadline->prototype:pressures',
				source: 'product-deadline',
				target: 'prototype',
				relation: 'pressures',
				strength: 0.72
			},
			{
				id: 'too-many-ideas->prototype:diffuses',
				source: 'too-many-ideas',
				target: 'prototype',
				relation: 'diffuses',
				strength: 0.66
			},
			{
				id: 'smaller-demo->product-deadline:serves',
				source: 'smaller-demo',
				target: 'product-deadline',
				relation: 'serves',
				strength: 0.82
			},
			{
				id: 'clear-story->smaller-demo:shapes',
				source: 'clear-story',
				target: 'smaller-demo',
				relation: 'shapes',
				strength: 0.74
			}
		]
	});
}

export function applyCommand(graph: GraphState, command: string) {
	const value = command.trim();
	if (!value) return 'Type a graph edit first.';

	const merge = value.match(/^merge\s+(.+?)\s+(?:and|with)\s+(.+)$/i);
	if (merge) return mergeNodesByLabel(graph, merge[1], merge[2]);

	const central = value.match(/^make\s+(.+?)\s+central$/i);
	if (central) return makeCentral(graph, central[1]);

	const boost = value.match(/^(?:boost|increase)\s+(.+)$/i);
	if (boost) return boostNode(graph, boost[1]);

	const rename = value.match(/^rename\s+(.+?)\s+to\s+(.+)$/i);
	if (rename) return renameNode(graph, rename[1], rename[2]);

	const connect = value.match(/^connect\s+(.+?)\s+to\s+(.+?)(?:\s+as\s+(.+))?$/i);
	if (connect) return connectNodes(graph, connect[1], connect[2], connect[3] ?? 'relates to');

	return 'I can merge nodes, make a node central, boost a node, rename a node, or connect two nodes.';
}

function normalizeNode(node: GraphNode): GraphNode {
	const label = String(node.label || 'untitled thought').trim();
	const id = node.id || slugify(label);
	const type = nodeTypes.includes(node.type) ? node.type : 'idea';

	return {
		...node,
		id,
		label,
		type,
		importance: clamp(Number(node.importance) || 5, 1, 10),
		confidence: clamp(Number(node.confidence) || 0.65, 0, 1),
		fx: node.fx ?? null,
		fy: node.fy ?? null
	};
}

function findNode(graph: GraphState, query: string) {
	const needle = slugify(query).replaceAll('-', ' ');
	return graph.nodes.find((node) => {
		const label = slugify(node.label).replaceAll('-', ' ');
		return label === needle || label.includes(needle) || needle.includes(label);
	});
}

function mergeNodesByLabel(graph: GraphState, first: string, second: string) {
	const keeper = findNode(graph, first);
	const merged = findNode(graph, second);

	if (!keeper || !merged) return `I could not find both "${first}" and "${second}".`;
	if (keeper.id === merged.id) return `"${keeper.label}" is already one node.`;

	keeper.label = `${keeper.label} / ${merged.label}`;
	keeper.importance = clamp(Math.max(keeper.importance, merged.importance) + 1, 1, 10);
	keeper.confidence = clamp((keeper.confidence + merged.confidence) / 2, 0, 1);
	keeper.type = keeper.type === 'idea' ? merged.type : keeper.type;

	graph.edges.forEach((edge) => {
		if (edge.source === merged.id) edge.source = keeper.id;
		if (edge.target === merged.id) edge.target = keeper.id;
		edge.id = `${edge.source}->${edge.target}:${slugify(edge.relation)}`;
	});

	graph.nodes.splice(graph.nodes.indexOf(merged), 1);
	graph.edges.splice(
		0,
		graph.edges.length,
		...graph.edges.filter((edge, index, all) => {
			if (edge.source === edge.target) return false;
			return all.findIndex((candidate) => candidate.id === edge.id) === index;
		})
	);
	graph.updatedAt = Date.now();

	return `Merged "${first}" and "${second}".`;
}

function makeCentral(graph: GraphState, query: string) {
	const node = findNode(graph, query);
	if (!node) return `I could not find "${query}".`;

	node.importance = 10;
	node.fx = 640;
	node.fy = 380;
	graph.updatedAt = Date.now();

	return `"${node.label}" is now central.`;
}

function boostNode(graph: GraphState, query: string) {
	const node = findNode(graph, query);
	if (!node) return `I could not find "${query}".`;

	node.importance = clamp(node.importance + 2, 1, 10);
	node.confidence = clamp(node.confidence + 0.08, 0, 1);
	graph.updatedAt = Date.now();

	return `Boosted "${node.label}".`;
}

function renameNode(graph: GraphState, query: string, label: string) {
	const node = findNode(graph, query);
	if (!node) return `I could not find "${query}".`;

	node.label = label.trim();
	graph.updatedAt = Date.now();

	return `Renamed "${query}" to "${node.label}".`;
}

function connectNodes(
	graph: GraphState,
	sourceQuery: string,
	targetQuery: string,
	relation: string
) {
	const source = findNode(graph, sourceQuery);
	const target = findNode(graph, targetQuery);

	if (!source || !target) return `I could not find both "${sourceQuery}" and "${targetQuery}".`;

	const edge: GraphEdge = {
		id: `${source.id}->${target.id}:${slugify(relation)}`,
		source: source.id,
		target: target.id,
		relation: relation.trim() || 'relates to',
		strength: 0.62
	};

	if (!graph.edges.some((candidate) => candidate.id === edge.id)) graph.edges.push(edge);
	graph.updatedAt = Date.now();

	return `Connected "${source.label}" to "${target.label}".`;
}
