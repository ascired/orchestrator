---
title: 'Light and dark color themes'
type: 'feature'
created: '2026-12-01'
status: 'done'
route: 'dispatch'
baseline_commit: '4b2dd6af9af9482727b349bbaab749813965d90c'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The workbench is light-only. Chrome, React Flow, modals, and form controls have no dark palette, and the chosen theme is not remembered.

**Approach:** Add a Light/Dark theme through CSS custom properties. Light stays the default so current screens and tests keep their look. A compact control in the top bar switches the theme, stores it, and sets `data-theme` on the document element. Dark follows the Linear / Vercel palette in the request. Business logic, the shell grid, button labels, existing aria-labels, and test files stay as they are.

## Boundaries & Constraints

**Always:** Default is light when `localStorage` key `ui-theme` is missing or not `dark`. The key stores `light` or `dark`. The document element gets `data-theme="light"` or `data-theme="dark"`. The toggle sits in the top bar beside Export, is 32px tall, is a neutral button, and has `aria-label="Toggle color theme"` plus a sun/moon icon and no new visible label. Dark canvas `#09090B`, surface `#111113`, elevated `#18181B`, border `#27272A`, text `#FAFAFA` / `#A1A1AA`, accent `#10B981`, warning `#F59E0B`, danger `#EF4444`, dots `#27272A`. Selected dark nodes use border `#3F3F46` or `#6366F1`. `[data-theme="dark"]` sets `color-scheme: dark`. Start and Accept stay the only accent fills. Route colors stay on the tier labels.

**Never:** Do not change runner, contracts, or canvas behavior (save, run, gates, edges, selection). Do not change `.shell` / `.main` grid, button text, or existing aria-labels. Do not edit `canvas.test.ts` or `canvas-model.test.ts`. Do not remove the hex those tests match inside the current rule blocks, the `--local` / `--hosted` hex declarations, `.start` using `var(--accent)`, or the return-stroke inline style that still contains `#767C88`. Do not parse critic deltas or letter text into a diff.

**Decisions:** Keep the full theme change in this spec. Light tokens alias the live values the tests already lock. `--bg-canvas: #F8FAFC`, `--bg-surface: #FFFFFF`, `--bg-surface-elevated: #F8FAFC`, `--border-subtle: #E2E8F0`, `--text-primary: #0F172A`, `--text-secondary: #64748B`, `--accent-primary: #0E6B56`, `--accent-warning: #8A4B08`, `--accent-danger: #8E2A2A`. Dark tokens are the Linear / Vercel palette. `--bg-canvas: #09090B`, `--bg-surface: #111113`, `--bg-surface-elevated: #18181B`, `--border-subtle: #27272A`, `--text-primary: #FAFAFA`, `--text-secondary: #A1A1AA`, `--accent-primary: #10B981`, `--accent-warning: #F59E0B`, `--accent-danger: #EF4444`. Diff tokens `--diff-add` and `--diff-del` are `rgba(16, 185, 129, 0.14)` and `rgba(239, 68, 68, 0.14)` in dark, with no string parsing and no new diff markup.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| First visit | No `ui-theme` | `data-theme="light"`, stored value `light`, current light chrome | N/A |
| Choose dark | Click the theme control | `data-theme="dark"`, `ui-theme=dark`, dark tokens on chrome, flow, modals, inputs | N/A |
| Reload | Stored `dark` or `light` | Same theme before the canvas is usable | N/A |
| Bad stored value | Any other string | Treat as light | N/A |
| Native select | Dark theme, Windows Chrome | Dropdown follows `color-scheme: dark` | N/A |

</frozen-after-approval>

## Code Map

- `apps/web/src/styles.css` — all chrome. `:root` tokens at lines 27–44 (`--surface #F8FAFC`, `--raised #FFFFFF`, `--ink #0F172A`, `--muted #64748B`, `--line #E2E8F0`, `--accent #0E6B56`, `--danger #8E2A2A`, `--local #1E4D78`, `--hosted #5C3D7A`). Reuse these names. Status, bible, decision, and token rules hardcode hex that tests match (`canvas.test.ts` ~1692, ~2806, ~3558, ~3678; `canvas-model.test.ts` ~52). Dark overrides must be separate rules. `.react-flow` forces `color-scheme: light` at line 300, which would keep xyflow edges and controls light unless a dark rule overrides it. No scrollbar rules yet. No add/delete diff classes: `.node-delta`, `.artifact-text`, `.run-record`, `.checklist-decision-note` are plain text.
- `apps/web/src/canvas.tsx` — top bar Export/Start at ~2487–2507. Insert the toggle beside Export, after the spacer, without moving Save ahead of it (`tabStops()[0]` must stay Save). `<ReactFlow>` at ~2723 has no `<Background>` or `<Controls>`. Return stroke inline `#767C88` at ~2776 must stay; the test reads that attribute (~1410).
- `apps/web/src/main.tsx` — import order and render. Apply the stored theme on `document.documentElement` before `createRoot`, so tests that never load this file stay on `:root` light.
- `apps/web/index.html` — `<meta name="color-scheme" content="light">`. Leave it, or set `light dark` only if that does not force dark when `data-theme` is light.
- `node_modules/@xyflow/react/dist/style.css` — edges, controls, and dots follow `--xy-edge-stroke*`, `--xy-controls-button-*`, `--xy-background-pattern-dots-color` and `light-dark()`, which honor `color-scheme`.
- Do not change `apps/web/src/canvas-model.ts`, `api.ts`, runner, or contracts.

## Tasks & Acceptance

**Execution:**
- [x] `apps/web/src/styles.css` — add the decided token names on `:root` and `[data-theme="dark"]` with the hex in Decisions, alias the existing names where a test does not require a hex literal, point unlocked chrome (backgrounds, borders, text, inputs, chips, modals, scrollbars) at those tokens, and add dark overrides for the hex-locked rules and for xyflow edges, controls, dots, and the selected node — so light source contracts stay true.
- [x] `apps/web/src/main.tsx` — read `ui-theme`, default `light`, set `data-theme` before paint.
- [x] `apps/web/src/canvas.tsx` — add the theme button beside Export and render `<Background />` plus `<Controls />` inside the existing `<ReactFlow>`, colored by the theme tokens. Leave the return-stroke inline style.
- [x] `apps/web/src/styles.css` — define `--diff-add` / `--diff-del` (`rgba(16, 185, 129, 0.14)` and `rgba(239, 68, 68, 0.14)` in dark). Do not invent diff markup. Letter text and inspector logs use primary text on the surface so they stay readable.

**Acceptance Criteria:**
- Given a clean profile, when the app opens, then the theme is light and `ui-theme` is `light`.
- Given light mode, when the theme control is activated, then the document is `data-theme="dark"`, the dark palette covers canvas, sidebars, inspector, top bar, modals, inputs, flow dots, controls, and edges, and a second activation returns to light.
- Given a reload, when `ui-theme` was `dark`, then the page opens dark.
- Given the existing web tests, when they run, then they pass with no edits to those files.

## Implementation Notes

- `apps/web/src/theme.ts` holds `applyStoredTheme` and `applyTheme`. `main.tsx` calls `applyStoredTheme()` before `createRoot`. The canvas toggle calls `applyTheme`.
- Light names alias the new tokens. Test-locked hex stays in the original rule blocks. Dark overrides are separate.
- Flow dots use `--xy-background-pattern-color: var(--border-subtle)` (`#E2E8F0` light, `#27272A` dark). Dark edges, controls, and the selected node border (`#6366F1`) are set on `[data-theme="dark"] .react-flow`.
- Dark inputs, node chips, and neutral hovers use `--bg-surface-elevated`. `--diff-add` and `--diff-del` are declared and not attached to markup.
- `apps/web/src/theme.test.ts` covers a missing key, a stored light or dark value, any other stored value, the toggle click, and `color-scheme: dark`. `npm test --workspace @orchestrator/web` — 109 passed. `npm run typecheck --workspace @orchestrator/web` — exit 0.
- A stored dark theme can still flash light until `main.tsx` runs. Tier route colors stay `#1E4D78` and `#5C3D7A` in both themes. The Windows Chrome select dropdown was not opened in a live browser.
- Review patches: a blocking head script sets `data-theme` before paint and the color-scheme meta is `light` again. Dark `--accent-foreground` is `#052E16`. Dark tier labels are `#93C5FD` and `#D8B4FE`. Light dots are `#CBD5E1`; dark dots stay `#27272A`. `scrollbar-color` is also on `*`. Controls pass `showInteractive={false}`. The toggle sets `aria-pressed` and has a focus outline. Theme tests cover a dark first click, both glyphs, flow chrome, dark computed aliases, and a real `main.tsx` import. Re-run: 110 passed, typecheck exit 0.

## Spec Change Log

## Review Triage Log

- **medium** — `main.tsx` applies the stored theme only after the module graph loads, so a stored dark theme can paint light first. `index.html` has no blocking script. Real: a module script does not run before the first paint.
- **medium** — `<meta name="color-scheme" content="light dark">` lets a dark OS paint dark UA chrome before CSS locks `color-scheme: light`. A `theme-color` meta is not a defect; the spec never asks for one. The flash itself is real.
- **medium** — Dark Start and Accept keep `--accent-foreground: #FFFFFF` on `#10B981`, about 2.5:1. Checked the luminance of `#10B981` against white.
- **medium** — `--local: #1E4D78` and `--hosted: #5C3D7A` stay on `#111113` in dark, about 2:1. The declarations must stay; the labels do not get a dark override.
- **medium** — Light flow dots use `--border-subtle` (`#E2E8F0`) on `#F8FAFC`, so the new dot grid disappears. Dark `#27272A` matches the required dot color; that half is not a defect.
- **low** — `scrollbar-color` is only on `html`, and it does not inherit. `.shell` hides the document scrollbar, so Firefox panes (sidebar, inspector, panels) keep the UA bar. The WebKit rules already cover Chrome.
- **high** — `<Controls />` defaults `showInteractive` to true. Its handler sets `nodesDraggable`, `nodesConnectable`, and `elementsSelectable` to the inverse of the current mix, so one click turns dragging and connecting off and element selection on. Confirmed in `@xyflow/react` `Controls.tsx`.
- **medium** — The theme button's name never changes, the icon is `aria-hidden`, and `button:focus-visible` later sets `outline: none`, so the icon-only control has no announced state and no focus ring. The outline reset is pre-existing and applies to every button; this control is the one with no text cue.
- **false** — No `storage` listener. The spec stores one document's choice. A second window staying put until reload is not a specified failure.
- **medium** — `theme.test.ts` mounts the toggle only from light, so a hard-coded `useState('light')` would still pass and the first click on a stored dark theme would not leave dark. Verification-gap evidence stands.
- **medium** — Startup is an `indexOf` on `main.tsx`. Moving the call into an uninvoked function above `createRoot(` would stay green. Verification-gap evidence stands.
- **low** — Neither glyph is asserted, so the moon path can render in both themes. Verification-gap evidence stands.
- **medium** — `.react-flow__background` and `.react-flow__controls` are never queried, so deleting them keeps the suite green. Verification-gap evidence stands.
- **medium** — Computed checks read `--accent-primary` and `--bg-canvas`, not `--accent` or `--raised`, so light fills can remain while those assertions pass. Verification-gap evidence stands.
- **medium** — The dark override block is not executed. Deleting it leaves the light hex rules and the `color-scheme` regex green. Verification-gap evidence stands.
- **low** — `localStorage` throw paths are untested. The `try/catch` is present. Filed disposition is defer; blocked storage is outside the matrix.
- **maybe-false** — The Windows Chrome `<select>` popup was not opened. `color-scheme: dark` is set. Opening a select in dark theme on Chrome for Windows would settle it. If the popup stayed white, that would be medium.

## Design Notes

Test-locked declarations stay as hex in their current blocks. Dark theme wins with a more specific selector and by overriding the custom properties. xyflow `light-dark()` values follow `.react-flow`'s `color-scheme`, so the dark rule must set that to `dark` and set the `--xy-*` variables to the dark tokens. `<Background>` and `<Controls>` are new nodes inside the flow pane, which is after the sidebar, so Save remains the first tab stop. There is no corporate-letter line diff in the DOM; coloring additions and deletions would mean parsing text, which is out of scope. The return loop stays `#767C88` in both themes because the test reads the inline style attribute.

## Verification

**Commands:**
- `npm test --workspace @orchestrator/web` -- expected: existing tests pass, including the stylesheet hex matches and the Accept computed color
- `npm run typecheck --workspace @orchestrator/web` -- expected: exit 0

**Manual checks (if no CLI):**
- Open the app with no `ui-theme`: light chrome, no white flash into dark.
- Toggle dark: inspector, Graphs, Prior runs, Tier routes, inputs, selects, React Flow dots, controls, and edges are dark; toggle back to light.
