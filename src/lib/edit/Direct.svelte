<script lang="ts">
	import { drag, pointer, select, zoom } from 'd3';
	import rough from 'roughjs/bundled/rough.cjs.js';
	import { untrack } from 'svelte';
	import { createGraphSimulation, type GraphSimulationController } from '$lib/graph/render';
	import {
		canvasSize,
		edgeOpacity,
		edgeWidth,
		nodeFill,
		nodeOpacity,
		nodeRadius,
		nodeRoughness,
		nodeStroke
	} from '$lib/graph/layout';
	import type { GraphNode, GraphState } from '$lib/graph/types';

	type Props = {
		graph: GraphState;
		selectedId: string | null;
		onSelect?: (id: string | null) => void;
		onNodeMoved?: () => void;
	};

	type RoughVisual = {
		id: string;
		radius: number;
		fill: string;
		stroke: string;
		roughness: number;
		opacity: number;
		selected: boolean;
	};

	let { graph, selectedId, onSelect = () => {}, onNodeMoved = () => {} }: Props = $props();

	let svgElement: SVGSVGElement | null = $state(null);
	let viewportElement: SVGGElement | null = $state(null);
	let viewportTransform = $state('translate(0,0) scale(1)');
	let tick = $state(0);
	let controller: GraphSimulationController | null = null;

	const topologyKey = $derived(
		`${graph.nodes.map((node) => node.id).join('|')}::${graph.edges
			.map((edge) => `${edge.source}-${edge.target}-${edge.relation}`)
			.join('|')}`
	);

	// In React this layer would usually split between useMemo for derived node styles
	// and useEffect for the D3 lifecycle. Svelte 5 lets those intentions stay separate.
	const renderedNodes = $derived.by(() => {
		track(tick);
		return graph.nodes.map((node) => ({
			node,
			x: node.x ?? canvasSize.width / 2,
			y: node.y ?? canvasSize.height / 2,
			radius: nodeRadius(node),
			fill: nodeFill(node),
			stroke: nodeStroke(node),
			roughness: nodeRoughness(node),
			opacity: nodeOpacity(node),
			selected: selectedId === node.id,
			label: truncateLabel(node.label)
		}));
	});

	const renderedEdges = $derived.by(() => {
		track(tick);
		return graph.edges
			.map((edge) => {
				const source = findNode(edge.source);
				const target = findNode(edge.target);
				if (!source || !target) return null;
				return {
					edge,
					source,
					target,
					width: edgeWidth(edge),
					opacity: edgeOpacity(edge),
					label: truncateLabel(edge.relation, 18)
				};
			})
			.filter((edge): edge is NonNullable<typeof edge> => Boolean(edge));
	});

	$effect(() => {
		track(topologyKey);
		controller?.destroy();
		controller = untrack(() =>
			createGraphSimulation(
				graph,
				() => {
					tick += 1;
				},
				canvasSize.width,
				canvasSize.height
			)
		);

		return () => {
			controller?.destroy();
			controller = null;
		};
	});

	$effect(() => {
		if (!svgElement) return;

		const selection = select(svgElement);
		const behavior = zoom<SVGSVGElement, unknown>()
			.scaleExtent([0.34, 2.8])
			.on('zoom', (event) => {
				viewportTransform = event.transform.toString();
			});

		selection.call(behavior);

		return () => {
			selection.on('.zoom', null);
		};
	});

	function findNode(id: string) {
		return graph.nodes.find((node) => node.id === id);
	}

	function track(value: unknown) {
		return value;
	}

	function draggable(element: SVGGElement, node: GraphNode) {
		let datum = node;
		const selection = select<SVGGElement, GraphNode>(element).datum(datum);
		const behavior = drag<SVGGElement, GraphNode>()
			.on('start', (event) => {
				onSelect(datum.id);
				if (!event.active) controller?.simulation.alphaTarget(0.26).restart();
				datum.fx = datum.x ?? canvasSize.width / 2;
				datum.fy = datum.y ?? canvasSize.height / 2;
			})
			.on('drag', (event) => {
				const [x, y] = viewportElement ? pointer(event, viewportElement) : [event.x, event.y];
				datum.fx = x;
				datum.fy = y;
				datum.x = x;
				datum.y = y;
				tick += 1;
			})
			.on('end', (event) => {
				if (!event.active) controller?.simulation.alphaTarget(0);
				datum.fx = null;
				datum.fy = null;
				onNodeMoved();
			});

		selection.call(behavior);

		return {
			update(next: GraphNode) {
				datum = next;
				selection.datum(datum);
			},
			destroy() {
				selection.on('.drag', null);
			}
		};
	}

	function roughNode(element: SVGGElement, visual: RoughVisual) {
		let shape: SVGElement | null = null;

		function draw(next: RoughVisual) {
			const svg = element.ownerSVGElement;
			if (!svg) return;

			shape?.remove();
			const nextShape = rough.svg(svg).circle(0, 0, next.radius * 2, {
				fill: next.fill,
				fillStyle: 'solid',
				roughness: next.roughness,
				bowing: 1.5,
				stroke: next.stroke,
				strokeWidth: next.selected ? 3.2 : 1.8,
				seed: stableSeed(next.id)
			});
			shape = nextShape;
			shape.setAttribute('opacity', String(next.opacity));
			shape.setAttribute('pointer-events', 'none');
			element.prepend(shape);
		}

		draw(visual);

		return {
			update: draw,
			destroy() {
				shape?.remove();
			}
		};
	}

	function stableSeed(value: string) {
		return [...value].reduce((seed, char) => seed + char.charCodeAt(0), 0) || 1;
	}

	function truncateLabel(value: string, max = 24) {
		return value.length > max ? `${value.slice(0, max - 1)}...` : value;
	}

	function edgeMidpoint(edge: { source: GraphNode; target: GraphNode }) {
		return {
			x: ((edge.source.x ?? canvasSize.width / 2) + (edge.target.x ?? canvasSize.width / 2)) / 2,
			y: ((edge.source.y ?? canvasSize.height / 2) + (edge.target.y ?? canvasSize.height / 2)) / 2
		};
	}
</script>

<svg
	bind:this={svgElement}
	data-graph-svg
	class="graph-surface"
	viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
	role="img"
	aria-label="Editable thought graph"
>
	<defs>
		<pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
			<path d="M 32 0 L 0 0 0 32" fill="none" stroke="#d7dee8" stroke-width="1" opacity="0.42" />
		</pattern>
	</defs>
	<rect width={canvasSize.width} height={canvasSize.height} fill="#fbfcf8" />
	<rect
		class="background-hit"
		width={canvasSize.width}
		height={canvasSize.height}
		fill="url(#grid)"
		role="button"
		tabindex="0"
		aria-label="Clear graph selection"
		onclick={() => onSelect(null)}
		onkeydown={(event) => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			onSelect(null);
		}}
	/>

	<g bind:this={viewportElement} transform={viewportTransform}>
		<g class="edges">
			{#each renderedEdges as item (item.edge.id)}
				<line
					x1={item.source.x ?? canvasSize.width / 2}
					y1={item.source.y ?? canvasSize.height / 2}
					x2={item.target.x ?? canvasSize.width / 2}
					y2={item.target.y ?? canvasSize.height / 2}
					stroke="#334155"
					stroke-linecap="round"
					stroke-width={item.width}
					opacity={item.opacity}
				/>
				{@const midpoint = edgeMidpoint(item)}
				<text x={midpoint.x} y={midpoint.y - 8} class="edge-label" text-anchor="middle">
					{item.label}
				</text>
			{/each}
		</g>

		<g class="nodes">
			{#each renderedNodes as item (item.node.id)}
				<g
					class:selected={item.selected}
					class="node"
					role="button"
					tabindex="0"
					aria-label={`Select ${item.node.label}`}
					transform={`translate(${item.x}, ${item.y})`}
					use:draggable={item.node}
					use:roughNode={{
						id: item.node.id,
						radius: item.radius,
						fill: item.fill,
						stroke: item.stroke,
						roughness: item.roughness,
						opacity: item.opacity,
						selected: item.selected
					}}
					onclick={(event) => {
						event.stopPropagation();
						onSelect(item.node.id);
					}}
					onkeydown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						event.stopPropagation();
						onSelect(item.node.id);
					}}
				>
					<circle r={item.radius + 12} fill="transparent" />
					<text class="node-label" y="-3" text-anchor="middle">{item.label}</text>
					<text class="node-meta" y="15" text-anchor="middle">
						{item.node.type} / {Math.round(item.node.confidence * 100)}%
					</text>
				</g>
			{/each}
		</g>
	</g>
</svg>

<style>
	.graph-surface {
		width: 100%;
		height: 100%;
		min-height: 520px;
		border: 1px solid #d9e2ec;
		background: #fbfcf8;
		touch-action: none;
	}

	.node {
		cursor: grab;
		outline: none;
	}

	.node:active {
		cursor: grabbing;
	}

	.node-label {
		fill: #172033;
		font-size: 15px;
		font-weight: 740;
		pointer-events: none;
	}

	.node-meta {
		fill: #607086;
		font-size: 10px;
		font-weight: 650;
		letter-spacing: 0;
		text-transform: uppercase;
		pointer-events: none;
	}

	.edge-label {
		fill: #64748b;
		font-size: 10px;
		font-weight: 650;
		letter-spacing: 0;
		paint-order: stroke;
		stroke: #fbfcf8;
		stroke-width: 5px;
		pointer-events: none;
	}
</style>
