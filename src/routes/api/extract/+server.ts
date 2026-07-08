import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { buildExtractionPrompt, graphSystemPrompt } from '$lib/extract/prompt';
import { graphFromExtraction } from '$lib/extract/schema';
import { slugify } from '$lib/graph/mutator';
import type { ExtractChunk, GraphState, NodeType, ProviderChoice } from '$lib/graph/types';

const encoder = new TextEncoder();

export const POST: RequestHandler = async ({ request }) => {
	const body = (await request.json().catch(() => ({}))) as {
		text?: string;
		provider?: ProviderChoice;
	};
	const text = body.text?.trim() ?? '';
	const requestedProvider = body.provider ?? 'auto';

	if (!text) {
		return streamChunks(async function* () {
			yield { type: 'error', message: 'Paste or dictate some text before extracting.' };
		});
	}

	return streamChunks(async function* () {
		const provider = resolveProvider(requestedProvider);
		yield { type: 'status', message: `Extracting with ${provider}.` };

		try {
			if (provider === 'openrouter') {
				yield* streamOpenRouter(text);
			} else if (provider === 'ollama') {
				yield* streamOllama(text);
			} else {
				yield* streamMockExtraction(text);
			}
		} catch (error) {
			yield {
				type: 'error',
				message: error instanceof Error ? error.message : 'Extraction failed.'
			};
		}
	});
};

function streamChunks(factory: () => AsyncGenerator<ExtractChunk>) {
	return new Response(
		new ReadableStream({
			async start(controller) {
				for await (const chunk of factory()) {
					controller.enqueue(encoder.encode(`${JSON.stringify(chunk)}\n`));
				}
				controller.enqueue(encoder.encode(`${JSON.stringify({ type: 'done' })}\n`));
				controller.close();
			}
		}),
		{
			headers: {
				'content-type': 'application/x-ndjson; charset=utf-8',
				'cache-control': 'no-store'
			}
		}
	);
}

function resolveProvider(requested: ProviderChoice): ProviderChoice {
	if (requested !== 'auto') return requested;

	const configured = env.LLM_PROVIDER as ProviderChoice | undefined;
	if (configured === 'openrouter' || configured === 'ollama' || configured === 'mock')
		return configured;
	if (env.OPENROUTER_API_KEY) return 'openrouter';
	if (env.OLLAMA_BASE_URL) return 'ollama';
	return 'mock';
}

async function* streamOpenRouter(text: string): AsyncGenerator<ExtractChunk> {
	const key = env.OPENROUTER_API_KEY;
	if (!key) throw new Error('OPENROUTER_API_KEY is required for OpenRouter extraction.');

	const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
		method: 'POST',
		headers: {
			authorization: `Bearer ${key}`,
			'content-type': 'application/json',
			'http-referer': env.PUBLIC_SITE_URL ?? 'http://localhost:5173',
			'x-title': 'Wisp Anchor'
		},
		body: JSON.stringify({
			model: env.OPENROUTER_MODEL ?? 'openrouter/auto',
			stream: true,
			messages: [
				{ role: 'system', content: graphSystemPrompt },
				{ role: 'user', content: buildExtractionPrompt(text) }
			]
		})
	});

	if (!response.ok || !response.body) {
		throw new Error(`OpenRouter returned ${response.status}.`);
	}

	let accumulated = '';
	for await (const value of readServerSentEvents(response.body)) {
		const delta = value?.choices?.[0]?.delta?.content;
		if (typeof delta !== 'string') continue;

		accumulated += delta;
		yield { type: 'token', value: delta };
	}

	yield { type: 'graph', graph: parseGraphText(accumulated, text) };
}

async function* streamOllama(text: string): AsyncGenerator<ExtractChunk> {
	const baseUrl = env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
	const response = await fetch(`${baseUrl.replace(/\/$/, '')}/api/chat`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({
			model: env.OLLAMA_MODEL ?? 'llama3.1',
			stream: true,
			messages: [
				{ role: 'system', content: graphSystemPrompt },
				{ role: 'user', content: buildExtractionPrompt(text) }
			]
		})
	});

	if (!response.ok || !response.body) throw new Error(`Ollama returned ${response.status}.`);

	let accumulated = '';
	for await (const payload of readJsonLines(response.body)) {
		const delta = payload?.message?.content;
		if (typeof delta !== 'string') continue;

		accumulated += delta;
		yield { type: 'token', value: delta };
	}

	yield { type: 'graph', graph: parseGraphText(accumulated, text) };
}

async function* streamMockExtraction(text: string): AsyncGenerator<ExtractChunk> {
	yield { type: 'status', message: 'No provider key found; using local heuristic extraction.' };
	await wait(120);
	yield { type: 'token', value: 'Finding repeated concepts...\n' };
	await wait(120);
	yield { type: 'token', value: 'Estimating importance and uncertainty...\n' };
	await wait(120);
	yield { type: 'graph', graph: heuristicGraph(text) };
}

async function* readServerSentEvents(body: ReadableStream<Uint8Array>) {
	const decoder = new TextDecoder();
	const reader = body.getReader();
	let buffer = '';

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;

		buffer += decoder.decode(value, { stream: true });
		const events = buffer.split('\n\n');
		buffer = events.pop() ?? '';

		for (const event of events) {
			const line = event
				.split('\n')
				.find((candidate) => candidate.startsWith('data: '))
				?.slice(6);
			if (!line || line === '[DONE]') continue;
			yield JSON.parse(line) as { choices?: Array<{ delta?: { content?: string } }> };
		}
	}
}

async function* readJsonLines(body: ReadableStream<Uint8Array>) {
	const decoder = new TextDecoder();
	const reader = body.getReader();
	let buffer = '';

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;

		buffer += decoder.decode(value, { stream: true });
		const lines = buffer.split('\n');
		buffer = lines.pop() ?? '';

		for (const line of lines) {
			if (!line.trim()) continue;
			yield JSON.parse(line) as { message?: { content?: string } };
		}
	}
}

function parseGraphText(value: string, transcript: string) {
	const stripped = value.replaceAll('```json', '').replaceAll('```', '').trim();
	const start = stripped.indexOf('{');
	const end = stripped.lastIndexOf('}');
	const json = start >= 0 && end >= start ? stripped.slice(start, end + 1) : stripped;
	return graphFromExtraction(JSON.parse(json), transcript);
}

function heuristicGraph(text: string): GraphState {
	const words = text
		.toLowerCase()
		.match(/[a-z][a-z'-]{2,}/g)
		?.filter((word) => !stopWords.has(word)) ?? ['thought'];
	const counts = new Map<string, number>();

	for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);

	const phrases = extractPhrases(text);
	for (const phrase of phrases) counts.set(phrase, (counts.get(phrase) ?? 0) + 2);

	const ranked = [...counts.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, Math.min(10, Math.max(5, counts.size)));

	const nodes = ranked.map(([label, count], index) => ({
		id: slugify(label),
		label,
		type: inferType(label),
		importance: Math.min(10, Math.max(3, 4 + count + (index < 2 ? 2 : 0))),
		confidence: Math.min(0.94, 0.52 + count * 0.08)
	}));

	const edges = nodes.slice(1).map((node, index) => ({
		id: `${nodes[0].id}->${node.id}:relates-to`,
		source: nodes[0].id,
		target: node.id,
		relation: index % 3 === 0 ? 'pressures' : index % 3 === 1 ? 'depends on' : 'clarifies',
		strength: Math.max(0.35, 0.78 - index * 0.05)
	}));

	return graphFromExtraction({ nodes, edges }, text);
}

function extractPhrases(text: string) {
	const matches = text
		.toLowerCase()
		.match(
			/\b(?:deadline|next move|prototype|clear story|voice input|local model|team|anxiety|fear|risk|demo|domain|launch|memory|constraint)\b/g
		);
	return [...new Set(matches ?? [])];
}

function inferType(label: string): NodeType {
	if (/\b(fear|anxiety|worry|hope|excited|stuck|relief)\b/.test(label)) return 'feeling';
	if (/\b(deadline|todo|ship|launch|submit|finish|demo|deploy|move)\b/.test(label)) return 'task';
	if (/\b(risk|block|unclear|fragile|failure|problem)\b/.test(label)) return 'risk';
	if (/\b(who|what|why|how|whether)\b/.test(label)) return 'question';
	if (/\b(limit|constraint|budget|time|domain|dns)\b/.test(label)) return 'constraint';
	return 'idea';
}

function wait(ms: number) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

const stopWords = new Set([
	'about',
	'after',
	'again',
	'all',
	'and',
	'any',
	'are',
	'but',
	'can',
	'for',
	'from',
	'have',
	'into',
	'just',
	'like',
	'more',
	'need',
	'not',
	'now',
	'one',
	'our',
	'out',
	'should',
	'that',
	'the',
	'there',
	'this',
	'too',
	'was',
	'with',
	'you'
]);
