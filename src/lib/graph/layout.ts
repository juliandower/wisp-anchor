import type { GraphEdge, GraphNode, NodeType } from './types';

export const canvasSize = {
	width: 1280,
	height: 760
};

export const forceParameters = {
	centerStrength: 0.08,
	chargeStrength: -780,
	collisionPadding: 22,
	linkBaseDistance: 136,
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

export type NodeShape =
	| 'circle'
	| 'oval'
	| 'rounded-rectangle'
	| 'diamond'
	| 'hexagon'
	| 'pentagon'
	| 'octagon'
	| 'cut-corner-rectangle';

export type NodeLabelLayout = {
	lines: string[];
	fontSize: number;
	lineHeight: number;
	y: number;
	metaY: number;
	truncated: boolean;
};

export const nodeShapes: Record<NodeType, NodeShape> = {
	idea: 'circle',
	feeling: 'oval',
	task: 'rounded-rectangle',
	risk: 'diamond',
	person: 'hexagon',
	place: 'pentagon',
	question: 'octagon',
	constraint: 'cut-corner-rectangle'
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const labelFontSizes = [13, 12.5, 12, 11.5, 11, 10.5, 10];
const radiusCache = new Map<string, number>();
let textMeasureContext: CanvasRenderingContext2D | null | undefined;

export function nodeRadius(node: Pick<GraphNode, 'importance' | 'label' | 'type'>) {
	const normalizedLabel = normalizeLabel(node.label);
	const cacheKey = `${node.type}:${node.importance}:${normalizedLabel}`;
	const cached = radiusCache.get(cacheKey);
	if (cached !== undefined) return cached;

	const importanceRadius = 20 + clamp(node.importance, 1, 10) * 3.8;
	const labelLength = normalizedLabel.length;
	const labelRadius = 34 + Math.min(48, Math.sqrt(Math.max(0, labelLength - 8)) * 5.2);
	const startingRadius = Math.round(Math.max(importanceRadius, labelRadius));
	const shape = nodeShape(node);
	const singleLineRadius = Math.ceil(
		measureNodeText(normalizedLabel, 10) / textAreaDimensions[shape][0]
	);
	const searchLimit = Math.max(startingRadius, singleLineRadius) + 2;

	for (let radius = startingRadius; radius <= searchLimit; radius += 1) {
		if (!layoutNodeLabel(normalizedLabel, radius, shape).truncated) {
			radiusCache.set(cacheKey, radius);
			return radius;
		}
	}

	radiusCache.set(cacheKey, searchLimit);
	return searchLimit;
}

const textAreaDimensions: Record<NodeShape, [number, number]> = {
	circle: [1.58, 1.34],
	oval: [1.56, 1.18],
	'rounded-rectangle': [1.6, 1.2],
	diamond: [1.05, 1.05],
	hexagon: [1.46, 1.26],
	pentagon: [1.3, 1.08],
	octagon: [1.4, 1.28],
	'cut-corner-rectangle': [1.5, 1.24]
};

export function layoutNodeLabel(value: string, radius: number, shape: NodeShape): NodeLabelLayout {
	const safeArea = nodeTextArea(radius, shape);
	let selected: Omit<NodeLabelLayout, 'y' | 'metaY'> | null = null;

	for (const fontSize of labelFontSizes) {
		const lineHeight = fontSize + 3;
		const wrapped = wrapNodeText(value, safeArea.width, fontSize, safeArea.maxLines);
		const contentHeight = fontSize + (wrapped.lines.length - 1) * lineHeight + 16 + 9.5;
		if (contentHeight > safeArea.height) continue;

		const candidate = { ...wrapped, fontSize, lineHeight };
		if (!selected) selected = candidate;
		if (!wrapped.truncated) {
			selected = candidate;
			break;
		}
	}

	selected ??= {
		...wrapNodeText(value, safeArea.width, 10, safeArea.maxLines),
		fontSize: 10,
		lineHeight: 13,
		truncated: true
	};

	const labelSpan = (selected.lines.length - 1) * selected.lineHeight;
	const y = -(labelSpan + 16) / 2;

	return { ...selected, y, metaY: y + labelSpan + 16 };
}

function nodeTextArea(radius: number, shape: NodeShape) {
	const [width, height] = textAreaDimensions[shape];
	const safeHeight = radius * height;

	return {
		width: radius * width,
		height: safeHeight,
		maxLines: Math.max(2, Math.min(4, Math.floor((safeHeight - 22) / 13)))
	};
}

function wrapNodeText(value: string, maxWidth: number, fontSize: number, maxLines: number) {
	const words = normalizeLabel(value).split(' ').filter(Boolean);
	const lines: string[] = [];
	let current = '';
	let truncated = false;

	for (const word of words) {
		const fittedWord = fitNodeTextToWidth(word, maxWidth, fontSize);
		truncated ||= fittedWord !== word;
		const next = current ? `${current} ${fittedWord}` : fittedWord;

		if (measureNodeText(next, fontSize) <= maxWidth) {
			current = next;
			continue;
		}

		if (current) lines.push(current);
		current = fittedWord;
	}

	if (current) lines.push(current);
	if (!lines.length) lines.push('Untitled');
	if (lines.length <= maxLines) return { lines, truncated };

	const visible = lines.slice(0, maxLines);
	visible[maxLines - 1] = fitNodeTextToWidth(
		lines.slice(maxLines - 1).join(' '),
		maxWidth,
		fontSize
	);
	return { lines: visible, truncated: true };
}

function fitNodeTextToWidth(value: string, maxWidth: number, fontSize: number) {
	if (measureNodeText(value, fontSize) <= maxWidth) return value;
	let low = 0;
	let high = value.length;

	while (low < high) {
		const middle = Math.ceil((low + high) / 2);
		const candidate = `${value.slice(0, middle).trimEnd()}…`;
		if (measureNodeText(candidate, fontSize) <= maxWidth) low = middle;
		else high = middle - 1;
	}

	return `${value.slice(0, low).trimEnd()}…`;
}

function normalizeLabel(value: string) {
	return value.trim().replace(/\s+/g, ' ') || 'Untitled';
}

function measureNodeText(value: string, fontSize: number) {
	if (typeof document !== 'undefined') {
		if (textMeasureContext === undefined) {
			textMeasureContext = document.createElement('canvas').getContext('2d');
		}
		if (textMeasureContext) {
			textMeasureContext.font = `740 ${fontSize}px Inter, ui-sans-serif, system-ui, sans-serif`;
			return textMeasureContext.measureText(value).width;
		}
	}

	return [...value].reduce((width, character) => {
		if (/[MW@#%]/.test(character)) return width + fontSize * 0.82;
		if (/[ilI1.,'|]/.test(character)) return width + fontSize * 0.3;
		return width + fontSize * 0.56;
	}, 0);
}

export function nodeOpacity() {
	return 0.96;
}

export function nodeRoughness() {
	return 1.08;
}

export function nodeStroke(node: Pick<GraphNode, 'type'>) {
	return nodePalette[node.type]?.stroke ?? nodePalette.idea.stroke;
}

export function nodeFill(node: Pick<GraphNode, 'type'>) {
	return nodePalette[node.type]?.fill ?? nodePalette.idea.fill;
}

export function nodeShape(node: Pick<GraphNode, 'type'>) {
	return nodeShapes[node.type] ?? nodeShapes.idea;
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
