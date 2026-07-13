# Wisp Anchor

Wisp Anchor turns messy transcript text into an editable thought graph: paste a session, extract structured nodes and edges, then drag, merge, centralize, undo, persist, and export.

## Motivation

The origin story is simple: some thoughts are too wispy to survive a blank document, but too meaningful to flatten into a checklist. This app anchors them as a graph first, then lets the structure stay soft enough to edit.

## First Milestone

- Paste text into the capture panel.
- POST to `/api/extract` and read newline-delimited JSON chunks.
- Validate model output with Zod.
- Render a D3 force graph with Svelte 5 runes.
- Drag nodes directly, undo with `$state` snapshots, persist to localStorage, export JSON/SVG.

The API route supports OpenRouter, Ollama, and a local mock extractor. The mock keeps the demo usable before provider keys are configured.

## Tech Choices

- SvelteKit with Svelte 5 runes
- TypeScript
- D3 v7 for force simulation, drag, pan, and zoom
- rough.js for hand-drawn node shapes
- Tailwind CSS v4
- Web Speech API push-to-talk component
- Zod validation
- Vercel adapter

## Environment

Copy `.env.example` into your deployment settings or local `.env`:

```sh
LLM_PROVIDER=openrouter
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openrouter/auto
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1
PUBLIC_SITE_URL=http://localhost:5173
```

## Quick Start

```sh
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. The built-in mock extractor keeps the app usable without an external model provider; configure the variables in [Environment](#environment) to use OpenRouter or Ollama.

## Usage

1. Paste transcript text into the capture panel.
2. Submit it to extract thoughts and relationships into a graph.
3. Drag, merge, or centralize nodes to refine the structure.
4. Undo changes as needed; the graph is persisted in local storage.
5. Export the finished graph as JSON or SVG.

## Contributing

Fork the repository, create a focused branch, and install the dependencies:

```sh
npm install
```

Before opening a pull request, run the checks below and include a clear description of the change and how it was tested.

## Checking

```sh
npm run check
npm run lint
npm run test
npm run build
```

## Deploying

The project is configured for Vercel through the generated SvelteKit adapter setup in `vite.config.ts`. Set the provider environment variables in Vercel, deploy the GitHub repo, then attach the custom domain after DNS is known.

[Live demo](https://wisp-anchor.juliandower.com)
