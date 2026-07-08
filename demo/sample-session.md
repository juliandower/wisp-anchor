# Wisp Anchor Sample Session

## Transcript

I keep looping around the launch deadline. The demo is close, but the story feels scattered. I am anxious that voice input will become a distraction before the paste flow is good. The best next move is to make the first graph reliable, then add speech and prompt edits with animation.

## Extracted Graph

```json
{
	"nodes": [
		{
			"id": "launch-deadline",
			"label": "launch deadline",
			"type": "task",
			"importance": 9,
			"confidence": 0.94
		},
		{ "id": "demo", "label": "demo", "type": "task", "importance": 7, "confidence": 0.86 },
		{
			"id": "scattered-story",
			"label": "scattered story",
			"type": "risk",
			"importance": 7,
			"confidence": 0.78
		},
		{ "id": "anxiety", "label": "anxiety", "type": "feeling", "importance": 6, "confidence": 0.82 },
		{
			"id": "voice-input",
			"label": "voice input",
			"type": "idea",
			"importance": 5,
			"confidence": 0.72
		},
		{
			"id": "paste-flow",
			"label": "paste flow",
			"type": "task",
			"importance": 9,
			"confidence": 0.9
		},
		{
			"id": "prompt-edits",
			"label": "prompt edits",
			"type": "idea",
			"importance": 6,
			"confidence": 0.74
		}
	],
	"edges": [
		{ "source": "launch-deadline", "target": "demo", "relation": "pressures", "strength": 0.82 },
		{ "source": "scattered-story", "target": "demo", "relation": "weakens", "strength": 0.68 },
		{ "source": "anxiety", "target": "voice-input", "relation": "questions", "strength": 0.58 },
		{ "source": "paste-flow", "target": "launch-deadline", "relation": "serves", "strength": 0.86 },
		{ "source": "prompt-edits", "target": "voice-input", "relation": "follows", "strength": 0.5 }
	]
}
```

## Edits

- `make paste flow central`
- `connect scattered story to prompt edits as motivates`
- `merge anxiety and scattered story`

The first milestone stops here: paste text, extract a validated graph, render it, drag nodes, undo, persist locally, and export JSON or SVG.
