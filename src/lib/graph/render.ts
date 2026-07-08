import {
	forceCenter,
	forceCollide,
	forceLink,
	forceManyBody,
	forceSimulation,
	forceX,
	forceY,
	type Simulation,
	type SimulationLinkDatum
} from 'd3';
import { canvasSize, forceParameters, linkDistance, nodeRadius } from './layout';
import type { GraphEdge, GraphNode, GraphState } from './types';

type SimLink = SimulationLinkDatum<GraphNode> & Pick<GraphEdge, 'id' | 'relation' | 'strength'>;

export interface GraphSimulationController {
	simulation: Simulation<GraphNode, undefined>;
	reheat: () => void;
	destroy: () => void;
}

export function seedNodePositions(
	nodes: GraphNode[],
	width = canvasSize.width,
	height = canvasSize.height
) {
	if (!nodes.length) return;

	const radius = Math.min(width, height) * 0.28;
	nodes.forEach((node, index) => {
		if (typeof node.x === 'number' && typeof node.y === 'number') return;

		const angle = (index / nodes.length) * Math.PI * 2;
		node.x = width / 2 + Math.cos(angle) * radius;
		node.y = height / 2 + Math.sin(angle) * radius;
	});
}

export function createGraphSimulation(
	graph: GraphState,
	onTick: () => void,
	width = canvasSize.width,
	height = canvasSize.height
): GraphSimulationController {
	seedNodePositions(graph.nodes, width, height);

	const links: SimLink[] = graph.edges.map((edge) => ({ ...edge }));

	const simulation = forceSimulation<GraphNode>(graph.nodes)
		.force('center', forceCenter(width / 2, height / 2).strength(forceParameters.centerStrength))
		.force('charge', forceManyBody<GraphNode>().strength(forceParameters.chargeStrength))
		.force(
			'link',
			forceLink<GraphNode, SimLink>(links)
				.id((node) => node.id)
				.distance((edge) => linkDistance(edge))
				.strength((edge) => Math.max(0.05, edge.strength * forceParameters.linkStrength))
		)
		.force(
			'collide',
			forceCollide<GraphNode>((node) => nodeRadius(node) + forceParameters.collisionPadding)
		)
		.force('x', forceX<GraphNode>(width / 2).strength(forceParameters.xStrength))
		.force('y', forceY<GraphNode>(height / 2).strength(forceParameters.yStrength))
		.alpha(0.92)
		.alphaDecay(0.038)
		.on('tick', onTick);

	return {
		simulation,
		reheat: () => simulation.alphaTarget(0.22).restart(),
		destroy: () => simulation.stop()
	};
}
