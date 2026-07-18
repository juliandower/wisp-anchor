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
		nodeShape,
		nodeStroke
	} from '$lib/graph/layout';
	import type { NodeShape } from '$lib/graph/layout';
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
		shape: NodeShape;
	};

	type NodeLabelLayout = {
		lines: string[];
		fontSize: number;
		lineHeight: number;
		y: number;
		metaY: number;
	};

	let { graph, selectedId, onSelect = () => {}, onNodeMoved = () => {} }: Props = $props();

	let svgElement: SVGSVGElement | null = $state(null);
	let viewportElement: SVGGElement | null = $state(null);
	let viewportTransform = $state('translate(0,0) scale(1)');
	let tick = $state(0);
	let controller: GraphSimulationController | null = null;
	let textMeasureContext: CanvasRenderingContext2D | null | undefined;

	const topologyKey = $derived(
		`${graph.nodes.map((node) => node.id).join('|')}::${graph.edges
			.map((edge) => `${edge.source}-${edge.target}-${edge.relation}`)
			.join('|')}`
	);

	// In React this layer would usually split between useMemo for derived node styles
	// and useEffect for the D3 lifecycle. Svelte 5 lets those intentions stay separate.
	const renderedNodes = $derived.by(() => {
		track(tick);
		return graph.nodes.map((node) => {
			const radius = nodeRadius(node);

			return {
				node,
				x: node.x ?? canvasSize.width / 2,
				y: node.y ?? canvasSize.height / 2,
				radius,
				fill: nodeFill(node),
				stroke: nodeStroke(node),
				shape: nodeShape(node),
				roughness: nodeRoughness(),
				opacity: nodeOpacity(),
				selected: selectedId === node.id,
				label: layoutNodeLabel(node.label, radius, nodeShape(node))
			};
		});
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
			const generator = rough.svg(svg);
			const options = {
				fill: next.fill,
				fillStyle: 'solid',
				roughness: next.roughness,
				bowing: 1.5,
				stroke: next.stroke,
				strokeWidth: next.selected ? 3.2 : 1.8,
				seed: stableSeed(next.id)
			};
			const r = next.radius;
			let nextShape: SVGElement;

			switch (next.shape) {
				case 'oval':
					nextShape = generator.ellipse(0, 0, r * 1.96, r * 1.64, options);
					break;
				case 'rounded-rectangle': {
					const width = r * 1.9;
					const height = r * 1.56;
					const corner = Math.min(16, r * 0.25);
					nextShape = generator.path(
						`M ${-width / 2 + corner} ${-height / 2} H ${width / 2 - corner} Q ${width / 2} ${-height / 2} ${width / 2} ${-height / 2 + corner} V ${height / 2 - corner} Q ${width / 2} ${height / 2} ${width / 2 - corner} ${height / 2} H ${-width / 2 + corner} Q ${-width / 2} ${height / 2} ${-width / 2} ${height / 2 - corner} V ${-height / 2 + corner} Q ${-width / 2} ${-height / 2} ${-width / 2 + corner} ${-height / 2} Z`,
						options
					);
					break;
				}
				case 'diamond':
					nextShape = generator.polygon(
						[
							[0, -r * 0.98],
							[r * 0.98, 0],
							[0, r * 0.98],
							[-r * 0.98, 0]
						],
						options
					);
					break;
				case 'hexagon':
					nextShape = generator.polygon(polygonPoints(6, r * 0.98, Math.PI / 6), options);
					break;
				case 'pentagon':
					nextShape = generator.polygon(polygonPoints(5, r * 0.98, -Math.PI / 2), options);
					break;
				case 'octagon':
					nextShape = generator.polygon(polygonPoints(8, r * 0.98, Math.PI / 8), options);
					break;
				case 'cut-corner-rectangle': {
					const x = r * 0.92;
					const y = r * 0.78;
					const cut = r * 0.24;
					nextShape = generator.polygon(
						[
							[-x + cut, -y],
							[x - cut, -y],
							[x, -y + cut],
							[x, y - cut],
							[x - cut, y],
							[-x + cut, y],
							[-x, y - cut],
							[-x, -y + cut]
						],
						options
					);
					break;
				}
				default:
					nextShape = generator.circle(0, 0, r * 2, options);
			}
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

	function polygonPoints(sides: number, radius: number, rotation: number): [number, number][] {
		return Array.from({ length: sides }, (_, index) => {
			const angle = rotation + (index / sides) * Math.PI * 2;
			return [Math.cos(angle) * radius, Math.sin(angle) * radius];
		});
	}

	function truncateLabel(value: string, max = 24) {
		if (value.length <= max) return value;
		if (max <= 3) return value.slice(0, max);
		return `${value.slice(0, max - 3).trimEnd()}...`;
	}

	function layoutNodeLabel(value: string, radius: number, shape: NodeShape): NodeLabelLayout {
		const safeArea = nodeTextArea(radius, shape);
		const candidates = [13, 12.5, 12, 11.5, 11, 10.5, 10];
		let fontSize = candidates.at(-1) ?? 10;
		let lineHeight = fontSize + 3;
		let lines = wrapText(value, safeArea.width, fontSize, safeArea.maxLines);

		for (const candidate of candidates) {
			const candidateLineHeight = candidate + 3;
			const candidateLines = wrapText(value, safeArea.width, candidate, safeArea.maxLines);
			const contentHeight =
				candidate + (candidateLines.length - 1) * candidateLineHeight + 16 + 9.5;
			if (contentHeight > safeArea.height) continue;

			fontSize = candidate;
			lineHeight = candidateLineHeight;
			lines = candidateLines;
			break;
		}

		const labelSpan = (lines.length - 1) * lineHeight;
		const y = -(labelSpan + 16) / 2;

		return { lines, fontSize, lineHeight, y, metaY: y + labelSpan + 16 };
	}

	function nodeTextArea(radius: number, shape: NodeShape) {
		const dimensions: Record<NodeShape, [number, number]> = {
			circle: [1.58, 1.34],
			oval: [1.56, 1.18],
			'rounded-rectangle': [1.6, 1.2],
			diamond: [1.05, 1.05],
			hexagon: [1.46, 1.26],
			pentagon: [1.3, 1.08],
			octagon: [1.4, 1.28],
			'cut-corner-rectangle': [1.5, 1.24]
		};
		const [width, height] = dimensions[shape];
		const safeHeight = radius * height;

		return {
			width: radius * width,
			height: safeHeight,
			maxLines: Math.max(2, Math.min(4, Math.floor((safeHeight - 22) / 13)))
		};
	}

	function wrapText(value: string, maxWidth: number, fontSize: number, maxLines: number) {
		const words = value.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
		const lines: string[] = [];
		let current = '';

		for (const word of words) {
			const safeWord = fitToWidth(word, maxWidth, fontSize);
			const next = current ? `${current} ${safeWord}` : safeWord;

			if (measureText(next, fontSize) <= maxWidth) {
				current = next;
				continue;
			}

			if (current) lines.push(current);
			current = safeWord;
		}

		if (current) lines.push(current);
		if (!lines.length) lines.push('Untitled');
		if (lines.length <= maxLines) return lines;

		const visible = lines.slice(0, maxLines);
		visible[maxLines - 1] = fitToWidth(lines.slice(maxLines - 1).join(' '), maxWidth, fontSize);
		return visible;
	}

	function fitToWidth(value: string, maxWidth: number, fontSize: number) {
		if (measureText(value, fontSize) <= maxWidth) return value;
		let low = 0;
		let high = value.length;

		while (low < high) {
			const middle = Math.ceil((low + high) / 2);
			const candidate = `${value.slice(0, middle).trimEnd()}…`;
			if (measureText(candidate, fontSize) <= maxWidth) low = middle;
			else high = middle - 1;
		}

		return `${value.slice(0, low).trimEnd()}…`;
	}

	function measureText(value: string, fontSize: number) {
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

	function edgeGeometry(edge: { source: GraphNode; target: GraphNode }) {
		const sourceX = edge.source.x ?? canvasSize.width / 2;
		const sourceY = edge.source.y ?? canvasSize.height / 2;
		const targetX = edge.target.x ?? canvasSize.width / 2;
		const targetY = edge.target.y ?? canvasSize.height / 2;
		const dx = targetX - sourceX;
		const dy = targetY - sourceY;
		const distance = Math.hypot(dx, dy) || 1;
		const unitX = dx / distance;
		const unitY = dy / distance;
		const maxInset = Math.max(0, distance / 2 - 6);
		const sourceInset = Math.min(nodeRadius(edge.source) + 10, maxInset);
		const targetInset = Math.min(nodeRadius(edge.target) + 10, maxInset);
		const x1 = sourceX + unitX * sourceInset;
		const y1 = sourceY + unitY * sourceInset;
		const x2 = targetX - unitX * targetInset;
		const y2 = targetY - unitY * targetInset;
		const normalX = -unitY;
		const normalY = unitX;
		const labelOffset = 17;

		return {
			x1,
			y1,
			x2,
			y2,
			labelX: (x1 + x2) / 2 + normalX * labelOffset,
			labelY: (y1 + y2) / 2 + normalY * labelOffset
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
		<radialGradient id="canvas-wash" cx="18%" cy="10%" r="90%">
			<stop offset="0%" stop-color="#fbf6e9" />
			<stop offset="100%" stop-color="#fffdf7" />
		</radialGradient>
		<pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse">
			<circle cx="1" cy="1" r="1" fill="#c8c9be" opacity="0.42" />
		</pattern>
	</defs>
	<rect width={canvasSize.width} height={canvasSize.height} fill="url(#canvas-wash)" />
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
				{@const geometry = edgeGeometry(item)}
				<line
					x1={geometry.x1}
					y1={geometry.y1}
					x2={geometry.x2}
					y2={geometry.y2}
					stroke="#405166"
					stroke-linecap="round"
					stroke-width={item.width}
					opacity={item.opacity}
				/>
				<text x={geometry.labelX} y={geometry.labelY} class="edge-label" text-anchor="middle">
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
						selected: item.selected,
						shape: item.shape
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
					<title>{item.node.label}</title>
					<circle r={item.radius + 12} fill="transparent" />
					<text
						class="node-label"
						y={item.label.y}
						font-size={item.label.fontSize}
						text-anchor="middle"
					>
						{#each item.label.lines as line, index (`${index}-${line}`)}
							<tspan x="0" dy={index === 0 ? 0 : item.label.lineHeight}>{line}</tspan>
						{/each}
					</text>
					<text class="node-meta" y={item.label.metaY} text-anchor="middle">
						{item.node.type}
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
		border: 0;
		background: #fffdf7;
		touch-action: none;
	}

	.background-hit {
		cursor: default;
	}

	.node {
		cursor: grab;
		outline: none;
	}

	.node:active {
		cursor: grabbing;
	}

	.node-label {
		fill: #202b2a;
		font-weight: 740;
		paint-order: stroke;
		pointer-events: none;
		stroke: rgb(255 253 247 / 0.76);
		stroke-linejoin: round;
		stroke-width: 3px;
	}

	.node.selected .node-label {
		fill: #164d46;
	}

	.node-meta {
		fill: #697573;
		font-size: 9.5px;
		font-weight: 650;
		letter-spacing: 0;
		text-transform: uppercase;
		pointer-events: none;
	}

	.edge-label {
		fill: #697573;
		font-size: 10px;
		font-weight: 650;
		letter-spacing: 0;
		paint-order: stroke;
		stroke: #fffdf7;
		stroke-width: 5px;
		pointer-events: none;
	}
</style>
