export type NodeType =
	'idea' | 'feeling' | 'task' | 'risk' | 'person' | 'place' | 'question' | 'constraint';

export type ProviderChoice = 'auto' | 'openrouter' | 'ollama' | 'mock';

export interface GraphNode {
	id: string;
	label: string;
	type: NodeType;
	importance: number;
	confidence: number;
	x?: number;
	y?: number;
	vx?: number;
	vy?: number;
	fx?: number | null;
	fy?: number | null;
}

export interface GraphEdge {
	id: string;
	source: string;
	target: string;
	relation: string;
	strength: number;
}

export interface GraphState {
	nodes: GraphNode[];
	edges: GraphEdge[];
	transcript: string;
	updatedAt: number;
}

export interface GraphSnapshot {
	reason: string;
	graph: GraphState;
	createdAt: number;
}

export interface ExtractChunk {
	type: 'status' | 'token' | 'graph' | 'error' | 'done';
	message?: string;
	value?: string;
	graph?: GraphState;
}
