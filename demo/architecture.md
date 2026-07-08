# Why Svelte 5 For Wisp Anchor

Wisp Anchor is a small surface with a lot of direct manipulation. The interesting state is not a form model; it is a live graph where a D3 force simulation mutates positions many times per second while the UI keeps transcript, extraction status, selection, history, and exports in sync.

Svelte 5 runes fit that shape:

- `$state` keeps graph nodes as mutable objects, so D3 can write `x`, `y`, `vx`, and `vy` directly.
- `$derived` keeps visual properties like radius, opacity, and roughness close to the graph data.
- `$effect` owns actual side effects: simulation lifecycle, pan and zoom binding, streaming extraction, and localStorage persistence.

React can absolutely build this, but it tends to introduce more coordination code for this particular project. You would likely use refs for D3-owned objects, `useMemo` for computed visual properties, `useEffect` for simulation setup and teardown, and manual guards to avoid stale closures during streamed extraction. Svelte 5 lets those concerns remain visible without turning every graph tick into component orchestration.

The rendering approach is intentionally hybrid:

- Svelte owns the SVG structure, selection state, and tool controls.
- D3 owns physical layout, drag behavior, and zoom transforms.
- rough.js owns the hand-drawn node aesthetic.
- Zod validates model output before the graph mutates.

That boundary is the core bet: direct DOM where interaction needs it, declarative state where product behavior needs it.
