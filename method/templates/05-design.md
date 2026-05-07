---
artifactType: design
frenchieMethodVersion: 1
feature:
stage: design
updatedAt:
status: draft
---

# Design

## Primary Flow

Describe the happy-path interaction step by step. Include entry point, key decision points, and the success state.

## States

| State | Trigger | UI / Copy | Notes |
|-------|---------|-----------|-------|
| Default |  |  |  |
| Loading |  |  |  |
| Empty |  |  |  |
| Error |  |  |  |
| Disabled |  |  |  |
| Permission denied |  |  |  |

## Accessibility

Cite WCAG 2.2 AA criteria by number for each applicable check:

- **1.4.3 Contrast (Minimum)** — text 4.5:1; large text 3:1
- **1.4.10 Reflow** — content reflows at 320 CSS px wide without horizontal scrolling
- **1.4.11 Non-text Contrast** — UI components 3:1 against adjacent colors
- **2.1.1 Keyboard** — every interaction reachable without a pointer
- **2.4.3 Focus Order** — tab order preserves meaning
- **2.4.7 Focus Visible** — focus indicator visible against the element's background
- **2.4.11 Focus Not Obscured (Minimum)** — sticky headers, cookie banners, and floating panels must not fully cover the focused element (new in 2.2)
- **2.5.5 Target Size (Enhanced)** — pointer targets ≥ 44×44 CSS px (AAA, recommended default)
- **2.5.8 Target Size (Minimum)** — pointer targets ≥ 24×24 CSS px (AA, new in 2.2)
- **3.3.1 Error Identification** — errors named in text, not by color alone
- **3.3.7 Redundant Entry** — do not re-ask for info the user already entered in the same flow (new in 2.2)
- **4.1.2 Name, Role, Value** — every control has an accessible name and reports its state

Keyboard map: list each shortcut, escape behavior, and focus trap if any.
Screen reader: name, role, live region usage, error announcements.

## Responsive

Describe behavior at mobile (≤ 480 px), tablet (481–1024 px), and desktop (≥ 1025 px). Mobile-first by default — describe the mobile layout first and call out what is added at larger breakpoints, not what is hidden on small screens.

## Copy

Microcopy for labels, buttons, empty states, errors, success confirmations, and tooltips. Plain language; localization implications if any.

## Implementation Notes

Constraints the implementer must honor: existing design tokens, component reuse, animation budgets, performance budgets, and any tested-elsewhere assumptions to preserve.
