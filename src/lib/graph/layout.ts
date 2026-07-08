import type { GraphEdge, GraphNode, NodeType } from './types';

export const canvasSize = {
	width: 1280,
	height: 760
};

export const forceParameters = {
	centerStrength: 0.08,
	chargeStrength: -620,
	collisionPadding: 12,
	linkBaseDistance: 112,
	linkStrength: 0.42,
	xStrength: 0.025,
	yStrength: 0.022
};

export const nodePalette: Record<NodeType, { fill: string; stroke: string }> = {
	idea: { fill: '#eaf4ff', stroke: '#2563eb' },
	feeling: { fill: '#fff1f2', stroke: '#e11d48' },
	task: { fill: '#ecfdf5', stroke: '#059669' },
	risk: { fill: '#fff7ed', stroke: '#ea580c' },
	person: { fill: '#f5f3ff', stroke: '#7c3aed' },
	place: { fill: '#ecfeff', stroke: '#0891b2' },
	question: { fill: '#fefce8', stroke: '#ca8a04' },
	constraint: { fill: '#f1f5f9', stroke: '#475569' }
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function nodeRadius(node: Pick<GraphNode, 'importance'>) {
	return 18 + clamp(node.importance, 1, 10) * 3.8;
}

export function nodeOpacity(node: Pick<GraphNode, 'confidence'>) {
	return 0.42 + clamp(node.confidence, 0, 1) * 0.58;
}

export function nodeRoughness(node: Pick<GraphNode, 'confidence'>) {
	return 0.75 + (1 - clamp(node.confidence, 0, 1)) * 2.8;
}

export function nodeStroke(node: Pick<GraphNode, 'type'>) {
	return nodePalette[node.type]?.stroke ?? nodePalette.idea.stroke;
}

export function nodeFill(node: Pick<GraphNode, 'type'>) {
	return nodePalette[node.type]?.fill ?? nodePalette.idea.fill;
}

export function edgeWidth(edge: Pick<GraphEdge, 'strength'>) {
	return 1.2 + clamp(edge.strength, 0, 1) * 4;
}

export function edgeOpacity(edge: Pick<GraphEdge, 'strength'>) {
	return 0.18 + clamp(edge.strength, 0, 1) * 0.52;
}

export function linkDistance(edge: Pick<GraphEdge, 'strength'>) {
	return forceParameters.linkBaseDistance + (1 - clamp(edge.strength, 0, 1)) * 90;
}
