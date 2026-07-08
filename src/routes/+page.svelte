<script lang="ts">
	import { browser } from '$app/environment';
	import Direct from '$lib/edit/Direct.svelte';
	import PromptBar from '$lib/edit/PromptBar.svelte';
	import Speech from '$lib/transcribe/Speech.svelte';
	import {
		applyCommand,
		cloneGraph,
		normalizeGraph,
		pushSnapshot,
		replaceGraph,
		restoreSnapshot,
		seedGraph
	} from '$lib/graph/mutator';
	import type { ExtractChunk, GraphSnapshot, GraphState, ProviderChoice } from '$lib/graph/types';

	const storageKey = 'wisp-anchor.graph.v1';

	let graph = $state<GraphState>(seedGraph());
	let snapshots = $state<GraphSnapshot[]>([]);
	let selectedId = $state<string | null>(null);
	let sourceText = $state(graph.transcript);
	let streamText = $state('');
	let status = $state('ready');
	let busy = $state(false);
	let provider = $state<ProviderChoice>('auto');
	let hydrated = $state(false);

	const selectedNode = $derived(graph.nodes.find((node) => node.id === selectedId) ?? null);
	const graphStats = $derived({
		nodes: graph.nodes.length,
		edges: graph.edges.length,
		confidence:
			graph.nodes.length === 0
				? 0
				: graph.nodes.reduce((total, node) => total + node.confidence, 0) / graph.nodes.length
	});

	// React would need a persistence useEffect and careful dependency hygiene here.
	// With runes, the localStorage side effect can follow the graph state directly.
	$effect(() => {
		if (!browser) return;
		const saved = localStorage.getItem(storageKey);
		if (saved) {
			try {
				replaceGraph(graph, normalizeGraph(JSON.parse(saved) as GraphState));
				sourceText = graph.transcript;
				status = 'restored';
			} catch {
				status = 'ready';
			}
		}
		hydrated = true;
	});

	$effect(() => {
		if (!browser || !hydrated) return;
		localStorage.setItem(storageKey, JSON.stringify(cloneGraph(graph)));
	});

	async function extractGraph() {
		if (!sourceText.trim() || busy) return;

		pushSnapshot(snapshots, graph, 'before extract');
		busy = true;
		status = 'extracting';
		streamText = '';

		try {
			const response = await fetch('/api/extract', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ text: sourceText, provider })
			});

			if (!response.body) throw new Error('The extraction stream did not open.');

			for await (const chunk of readChunks(response.body)) {
				if (chunk.type === 'status' && chunk.message) status = chunk.message;
				if (chunk.type === 'token' && chunk.value) streamText += chunk.value;
				if (chunk.type === 'error' && chunk.message) throw new Error(chunk.message);
				if (chunk.type === 'graph' && chunk.graph) {
					replaceGraph(graph, chunk.graph);
					sourceText = graph.transcript;
					status = 'graph updated';
				}
			}
		} catch (error) {
			status = error instanceof Error ? error.message : 'extract failed';
		} finally {
			busy = false;
		}
	}

	async function* readChunks(body: ReadableStream<Uint8Array>) {
		const reader = body.getReader();
		const decoder = new TextDecoder();
		let buffer = '';

		while (true) {
			const { done, value } = await reader.read();
			if (done) break;

			buffer += decoder.decode(value, { stream: true });
			const lines = buffer.split('\n');
			buffer = lines.pop() ?? '';

			for (const line of lines) {
				if (!line.trim()) continue;
				yield JSON.parse(line) as ExtractChunk;
			}
		}
	}

	function runCommand(command: string) {
		pushSnapshot(snapshots, graph, command);
		status = applyCommand(graph, command);
	}

	function undo() {
		const snapshot = snapshots.pop();
		if (!snapshot) return;

		restoreSnapshot(graph, snapshot);
		sourceText = graph.transcript;
		status = `undid ${snapshot.reason}`;
	}

	function markNodeMoved() {
		graph.updatedAt = Date.now();
		status = 'node moved';
	}

	function appendTranscript(value: string) {
		sourceText = `${sourceText.trim()} ${value}`.trim();
		status = 'voice captured';
	}

	function exportJson() {
		download(
			'wisp-anchor-graph.json',
			JSON.stringify(cloneGraph(graph), null, 2),
			'application/json'
		);
	}

	function exportSvg() {
		const svg = document.querySelector('[data-graph-svg]');
		if (!svg) return;

		download(
			'wisp-anchor-graph.svg',
			new XMLSerializer().serializeToString(svg),
			'image/svg+xml;charset=utf-8'
		);
	}

	function download(filename: string, content: string, type: string) {
		const blob = new Blob([content], { type });
		const href = URL.createObjectURL(blob);
		const anchor = document.createElement('a');
		anchor.href = href;
		anchor.download = filename;
		anchor.click();
		URL.revokeObjectURL(href);
	}
</script>

<svelte:head>
	<title>Wisp Anchor</title>
	<meta
		name="description"
		content="A Svelte 5 thought graph for turning transcripts into editable anchors."
	/>
</svelte:head>

<main class="app-shell">
	<header class="topbar">
		<div>
			<p>Wisp Anchor</p>
			<h1>Transcript to editable thought graph</h1>
		</div>
		<div class="metrics" aria-label="Graph metrics">
			<span>{graphStats.nodes} nodes</span>
			<span>{graphStats.edges} edges</span>
			<span>{Math.round(graphStats.confidence * 100)}% confidence</span>
		</div>
	</header>

	<section class="workspace">
		<aside class="input-panel" aria-label="Transcript input">
			<div class="panel-header">
				<div>
					<p>source</p>
					<h2>Capture</h2>
				</div>
				<Speech onTranscript={appendTranscript} disabled={busy} />
			</div>

			<textarea bind:value={sourceText} disabled={busy} aria-label="Transcript text"></textarea>

			<div class="node-detail">
				<p>selection</p>
				{#if selectedNode}
					<h3>{selectedNode.label}</h3>
					<dl>
						<div>
							<dt>type</dt>
							<dd>{selectedNode.type}</dd>
						</div>
						<div>
							<dt>importance</dt>
							<dd>{selectedNode.importance}/10</dd>
						</div>
						<div>
							<dt>confidence</dt>
							<dd>{Math.round(selectedNode.confidence * 100)}%</dd>
						</div>
					</dl>
				{:else}
					<h3>No node selected</h3>
					<p class="quiet">Drag the graph, select a node, or apply a command.</p>
				{/if}
			</div>

			{#if streamText}
				<pre class="stream">{streamText}</pre>
			{/if}
		</aside>

		<section class="graph-panel" aria-label="Graph editor">
			<Direct
				{graph}
				{selectedId}
				onSelect={(id) => (selectedId = id)}
				onNodeMoved={markNodeMoved}
			/>
		</section>
	</section>

	<PromptBar
		{busy}
		{provider}
		{status}
		canUndo={snapshots.length > 0}
		onCommand={runCommand}
		onExtract={extractGraph}
		onUndo={undo}
		onExportJson={exportJson}
		onExportSvg={exportSvg}
		onProviderChange={(next) => (provider = next)}
	/>
</main>
