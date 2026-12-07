<script lang="ts">
	import { Download, FileJson, Play, RotateCcw, WandSparkles } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import type { ProviderChoice } from '$lib/graph/types';

	type Props = {
		busy: boolean;
		canUndo: boolean;
		provider: ProviderChoice;
		status: string;
		onCommand: (command: string) => void;
		onExtract: () => void;
		onUndo: () => void;
		onExportJson: () => void;
		onExportSvg: () => void;
		onProviderChange: (provider: ProviderChoice) => void;
	};

	let {
		busy,
		canUndo,
		provider,
		status,
		onCommand,
		onExtract,
		onUndo,
		onExportJson,
		onExportSvg,
		onProviderChange
	}: Props = $props();

	let command = $state('');
	let commandFocused = $state(false);
	let keyboardInset = $state(0);

	const canApply = $derived(command.trim().length > 0 && !busy);
	function submit() {
		if (!canApply) return;
		onCommand(command);
		command = '';
	}

	function updateKeyboardInset() {
		if (!commandFocused || !window.visualViewport) {
			keyboardInset = 0;
			return;
		}

		const viewport = window.visualViewport;
		keyboardInset = Math.max(
			0,
			Math.round(window.innerHeight - viewport.height - viewport.offsetTop)
		);
	}

	function setCommandFocus(focused: boolean) {
		commandFocused = focused;
		requestAnimationFrame(updateKeyboardInset);
	}

	onMount(() => {
		const viewport = window.visualViewport;
		if (!viewport) return;

		viewport.addEventListener('resize', updateKeyboardInset);
		viewport.addEventListener('scroll', updateKeyboardInset);

		return () => {
			viewport.removeEventListener('resize', updateKeyboardInset);
			viewport.removeEventListener('scroll', updateKeyboardInset);
		};
	});
</script>

<section
	class="prompt-bar"
	class:command-focused={commandFocused}
	style={`--keyboard-inset: ${keyboardInset}px`}
	aria-label="Graph controls"
>
	<form class="command" onsubmit={(event) => (event.preventDefault(), submit())}>
		<div class="command-copy">
			<input
				bind:value={command}
				placeholder="e.g. rename prototype to demo"
				aria-label="Graph edit command"
				enterkeyhint="done"
				disabled={busy}
				onfocus={() => setCommandFocus(true)}
				onblur={() => setCommandFocus(false)}
			/>
		</div>
		<button type="submit" disabled={!canApply} title="Apply command" aria-label="Apply command">
			<WandSparkles size={17} />
		</button>
	</form>

	<div class="actions">
		<button
			class="extract-button"
			type="button"
			onclick={onExtract}
			disabled={busy}
			title="Extract graph"
			aria-label="Extract graph"
		>
			<Play size={17} />
		</button>
		<button
			type="button"
			onclick={onUndo}
			disabled={!canUndo || busy}
			title="Undo"
			aria-label="Undo"
		>
			<RotateCcw size={17} />
		</button>
		<button type="button" onclick={onExportJson} title="Export JSON" aria-label="Export JSON">
			<FileJson size={17} />
		</button>
		<button type="button" onclick={onExportSvg} title="Export SVG" aria-label="Export SVG">
			<Download size={17} />
		</button>
		<select
			aria-label="LLM provider"
			value={provider}
			disabled={busy}
			onchange={(event) => onProviderChange(event.currentTarget.value as ProviderChoice)}
		>
			<option value="auto">auto</option>
			<option value="openrouter">OpenRouter</option>
			<option value="ollama">Ollama</option>
			<option value="mock">mock</option>
		</select>
	</div>

	<p class="status" role="status" aria-live="polite">{status}</p>
</section>

<style>
	.prompt-bar {
		display: grid;
		grid-template-columns: minmax(260px, 1fr) auto minmax(140px, 0.24fr);
		gap: 12px;
		align-items: center;
		padding: 12px 20px 14px;
		border-top: 1px solid #d8d4c9;
		background: rgb(250 248 241 / 0.92);
		backdrop-filter: blur(18px);
		box-shadow: 0 -8px 24px rgb(15 23 42 / 0.05);
	}

	.command,
	.actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.command-copy {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		border: 1px solid #d8d4c9;
		border-radius: 12px 12px 12px 4px;
		background: #fffdf7;
		box-shadow: 0 1px 2px rgb(15 23 42 / 0.04);
	}

	input,
	select {
		min-width: 0;
		border: 0;
		background: transparent;
		color: #202b2a;
		font: inherit;
		outline: none;
	}

	.command-copy:focus-within {
		outline: 2px solid #267267;
		outline-offset: 2px;
	}

	input {
		width: 100%;
		height: 38px;
		padding: 0 10px;
	}

	input::placeholder {
		color: #68746c;
	}

	select {
		height: 40px;
		padding: 0 28px 0 10px;
		border: 1px solid #d8d4c9;
		border-radius: 12px;
		background: #fffdf7;
		box-shadow: 0 1px 2px rgb(15 23 42 / 0.04);
	}

	button {
		display: inline-grid;
		width: 40px;
		height: 40px;
		place-items: center;
		border: 1px solid #d8d4c9;
		border-radius: 12px;
		background: #fffdf7;
		color: #202b2a;
		box-shadow: 0 1px 2px rgb(15 23 42 / 0.05);
		transition:
			border-color 140ms ease,
			background 140ms ease,
			color 140ms ease,
			transform 140ms ease;
	}

	button:hover:not(:disabled) {
		border-color: #267267;
		color: #267267;
		transform: translateY(-1px);
	}

	.extract-button {
		border-color: #164d46;
		background: #164d46;
		color: #ffffff;
	}

	.extract-button:hover:not(:disabled) {
		border-color: #267267;
		background: #267267;
		color: #ffffff;
	}

	button:disabled,
	input:disabled,
	select:disabled {
		cursor: not-allowed;
		opacity: 0.45;
	}

	.status {
		margin: 0;
		color: #697573;
		font-size: 12px;
		font-weight: 650;
		overflow-wrap: anywhere;
		padding: 0 2px;
	}

	@media (max-width: 860px) {
		.prompt-bar {
			grid-template-columns: 1fr;
		}

		.actions {
			flex-wrap: wrap;
		}
	}

	@media (max-width: 560px) {
		.prompt-bar {
			position: fixed;
			z-index: 20;
			right: 0;
			bottom: max(var(--keyboard-inset, 0px), env(safe-area-inset-bottom));
			left: 0;
			gap: 8px;
			padding: 9px 12px;
			transition: bottom 120ms ease-out;
		}

		.actions {
			flex-wrap: nowrap;
			overflow-x: auto;
			overscroll-behavior-x: contain;
			scrollbar-width: none;
		}

		.actions::-webkit-scrollbar {
			display: none;
		}

		.actions select {
			margin-left: auto;
		}

		.status {
			font-size: 11px;
		}

		.command-focused {
			box-shadow: 0 -12px 30px rgb(15 23 42 / 0.12);
		}
	}
</style>
