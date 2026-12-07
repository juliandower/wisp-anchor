<script lang="ts">
	import { Mic, Square } from '@lucide/svelte';
	import { browser } from '$app/environment';

	type Props = {
		onTranscript: (value: string) => void;
		disabled?: boolean;
	};

	type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

	interface SpeechRecognitionLike {
		continuous: boolean;
		interimResults: boolean;
		lang: string;
		onresult: ((event: SpeechRecognitionEventLike) => void) | null;
		onend: (() => void) | null;
		onerror: (() => void) | null;
		start: () => void;
		stop: () => void;
		abort: () => void;
	}

	interface SpeechRecognitionEventLike {
		resultIndex: number;
		results: {
			length: number;
			[index: number]: {
				isFinal: boolean;
				[index: number]: {
					transcript: string;
				};
			};
		};
	}

	let { onTranscript, disabled = false }: Props = $props();

	let active = $state(false);
	let supported = $state(false);
	let interim = $state('');
	let recognition: SpeechRecognitionLike | null = null;

	$effect(() => {
		if (!browser) return;

		const SpeechRecognition = getSpeechRecognition();
		supported = Boolean(SpeechRecognition);
		if (!SpeechRecognition) return;

		recognition = new SpeechRecognition();
		recognition.continuous = true;
		recognition.interimResults = true;
		recognition.lang = 'en-US';
		recognition.onresult = (event) => {
			let finalText = '';
			let interimText = '';

			for (let index = event.resultIndex; index < event.results.length; index += 1) {
				const result = event.results[index];
				if (result.isFinal) finalText += result[0].transcript;
				else interimText += result[0].transcript;
			}

			interim = interimText;
			if (finalText.trim()) onTranscript(finalText.trim());
		};
		recognition.onend = () => {
			active = false;
			interim = '';
		};
		recognition.onerror = () => {
			active = false;
		};

		const keydown = (event: KeyboardEvent) => {
			if (event.code !== 'Space' || event.repeat || disabled || isTypingTarget(event.target))
				return;
			event.preventDefault();
			start();
		};
		const keyup = (event: KeyboardEvent) => {
			if (event.code !== 'Space' || isTypingTarget(event.target)) return;
			event.preventDefault();
			stop();
		};

		window.addEventListener('keydown', keydown);
		window.addEventListener('keyup', keyup);

		return () => {
			window.removeEventListener('keydown', keydown);
			window.removeEventListener('keyup', keyup);
			recognition?.abort();
		};
	});

	function getSpeechRecognition() {
		const speechWindow = window as Window & {
			SpeechRecognition?: SpeechRecognitionConstructor;
			webkitSpeechRecognition?: SpeechRecognitionConstructor;
		};
		return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
	}

	function isTypingTarget(target: EventTarget | null) {
		if (!(target instanceof HTMLElement)) return false;
		const tag = target.tagName.toLowerCase();
		return ['input', 'textarea', 'button', 'select'].includes(tag) || target.isContentEditable;
	}

	function start() {
		if (!recognition || active || disabled) return;
		active = true;
		recognition.start();
	}

	function stop() {
		if (!recognition || !active) return;
		recognition.stop();
	}
</script>

<div class="speech" data-active={active}>
	<button
		type="button"
		disabled={!supported || disabled}
		aria-pressed={active}
		aria-label={active ? 'Stop voice input' : 'Start voice input'}
		title={supported ? 'Hold space or press for voice input' : 'Speech recognition unavailable'}
		onpointerdown={start}
		onpointerup={stop}
		onpointerleave={stop}
		onpointercancel={stop}
		onblur={stop}
		onkeydown={(event) => {
			if (event.key === ' ' || event.key === 'Enter') {
				event.preventDefault();
				if (!event.repeat) start();
			}
		}}
		onkeyup={(event) => {
			if (event.key === ' ' || event.key === 'Enter') {
				event.preventDefault();
				stop();
			}
		}}
	>
		{#if active}
			<Square size={17} />
		{:else}
			<Mic size={17} />
		{/if}
	</button>
	<span>{active ? interim || 'listening' : supported ? 'voice' : 'unavailable'}</span>
</div>

<style>
	.speech {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		color: #697573;
		font-size: 12px;
		font-weight: 700;
	}

	button {
		display: inline-grid;
		width: 38px;
		height: 38px;
		place-items: center;
		border: 1px solid #d8d4c9;
		border-radius: 12px 12px 12px 4px;
		background: #fffdf7;
		color: #202b2a;
		box-shadow: 0 1px 2px rgb(15 23 42 / 0.04);
		transition:
			border-color 140ms ease,
			background 140ms ease,
			color 140ms ease;
	}

	.speech[data-active='true'] button {
		border-color: #be123c;
		background: #fff1f2;
		color: #be123c;
	}

	span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	@media (max-width: 560px) {
		span {
			display: none;
		}
	}
</style>
