# /design

Produce product/UI design guidance for user-facing changes.

Use repository conventions and appropriate design research. Capture user flows, information architecture, states, copy/interaction notes, accessibility considerations, responsive behavior, and Markdown wireframes where useful.

Artifact contract: write or update the canonical `05-design.md`. Do not create `03-design.md` or renumber design ahead of test cases and implementation planning. Preserve TDD order: test cases live in `03-test-case.md`, implementation plan lives in `04-implementation-plan.md`, and product/UI design lives in `05-design.md`.

Conditional command: required when the task changes user experience.

## Clickable Prototype

In Lead / Implementer mode (`workflows/lead-implementer.md`), a task with a new screen waits for an owner-approved clickable prototype before any code.

- Files: `index.html`, `proto.js`, and `proto.css`, in the project's prototype folder, or in `prototype/` inside the feature folder when the project has none.
- Presets are grouped by flow or screen state, with a picker. Add a light/dark theme switch. Use realistic copy and states from `05-design.md`.
- Serve it over http with caching off (for example, any static file server that sends `Cache-Control: no-store`), not `file://`. Check the narrowest supported width.
- Parallel tracks add a `proto-<track>.js` file that registers its presets (see Parallel Tracks in the workflow).
- The Designer builds it. The Lead briefs and reviews it and never edits it.
- Record approval as `prototype-approved: <path>` in `state.json.decisions[]`, with the owner's words as the reason.
- `05-design.md` links the prototype.

Alias: `/frenchie-design`.
