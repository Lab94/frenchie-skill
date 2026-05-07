# UX Design And Accessibility

For user-facing work, capture:

- primary flow and alternate/error states
- responsive behavior (mobile-first)
- keyboard and screen-reader considerations
- form labels, focus states, color contrast, and copy
- loading/empty/error/disabled/permission-denied affordances

Apply WCAG 2.2 guidance where relevant and follow the existing design system first.

## Accessibility Workflow

1. Identify user goals and primary tasks.
2. Map keyboard order, focus states, and escape/close behavior.
3. Check screen reader names, roles, descriptions, live regions, and error announcements.
4. Apply WCAG 2.2 AA criteria explicitly:
   - **1.4.3 Contrast (Minimum)** — text 4.5:1; large text 3:1
   - **1.4.10 Reflow** — content reflows at 320 CSS px wide without horizontal scrolling
   - **1.4.11 Non-text Contrast** — UI components 3:1 against adjacent colors
   - **2.1.1 Keyboard** — all functionality reachable from keyboard
   - **2.4.3 Focus Order** — focus order preserves meaning
   - **2.4.7 Focus Visible** — keyboard focus indicator is visible
   - **2.4.11 Focus Not Obscured (Minimum)** — sticky headers, cookie banners, and floating panels must not fully cover the focused element (new in 2.2)
   - **2.5.5 Target Size (Enhanced)** — pointer targets ≥ 44×44 CSS px (AAA, recommended default)
   - **2.5.8 Target Size (Minimum)** — pointer targets ≥ 24×24 CSS px (AA, new in 2.2)
   - **3.3.1 Error Identification** — errors identified in text
   - **3.3.7 Redundant Entry** — info already entered is preserved across the flow (new in 2.2)
   - **4.1.2 Name, Role, Value** — every UI control has accessible name, role, and value
5. Cover loading, empty, error, disabled, and permission-denied states.
6. Verify responsive behavior across mobile, tablet, and desktop breakpoints.

## Heuristic Checks

Apply Nielsen's 10 usability heuristics during review: visibility of system status, match with the real world, user control and freedom, consistency and standards, error prevention, recognition over recall, flexibility and efficiency, aesthetic and minimalist design, help users recognize and recover from errors, help and documentation.

Where relevant, sanity-check against:

- **Fitts's Law** — target size and distance affect click time; bigger and closer is faster.
- **Hick's Law** — more choices increase decision time; reduce options or group them.
- **Jakob's Law** — users expect your product to behave like the others they already use; deviate only when the deviation is the value.
- **Doherty Threshold** — feedback under ~400 ms keeps users engaged; show progress for anything slower.

## Design Artifact Expectations

`/design` produces `05-design.md` using the canonical template. Include the primary flow, states table, accessibility checks (cite WCAG criteria by number), responsive behavior (mobile-first), copy notes, and implementation constraints. For UI changes, call out keyboard interactions and screen reader behavior explicitly; for content changes, call out plain-language and localization implications.

## Quality Bar

Follow the existing product design system first. Prefer existing tokens, components, and patterns over introducing new ones. When the repository has no clear pattern, choose a simple accessible control model before adding visual complexity. Mobile-first CSS — base styles target small screens, then progressively enhance via min-width media queries.
