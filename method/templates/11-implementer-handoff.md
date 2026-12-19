---
artifactType: implementer-handoff
frenchieMethodVersion: 1
feature:
stage: task-plan
updatedAt:
status: draft
---

# Implementer Handoff

The Lead fills every `<...>` during `/task-plan` and gives this file to the Implementer. It must stand on its own: the Implementer may be another agent, in another host, with no memory of the planning chat. See `workflows/lead-implementer.md`.

## Task

You are the Implementer for <task title> (feature `<slug>`). The Lead planned this task and will review your work. You build and test it.

## Workspace

- Work only inside `<absolute worktree path>` on branch `<branch>`.
- Start every shell command with `cd <absolute worktree path> &&` and use absolute paths for file edits.
- Never touch the main checkout `<main checkout path>` or other worktrees (`<paths to leave alone>`).
- Environment setup before commands: `<setup line, or "none">`.

## Read First

1. Project rules: `<CLAUDE.md, AGENTS.md, CONTRIBUTING.md, ...>`.
2. Method artifacts in `<artifact folder>`: `state.json`, `01-requirement.md` to `04-implementation-plan.md`, and `05-design.md` when present.
3. Method command docs for `/implement`, `/run-test`, and `/fix-review` at `<path to Method commands>`.

## Scope

- Build: `<steps from 04, or "every step in 04-implementation-plan.md">`.
- Files you own: `<list>`.
- Out of scope: `<list>`.

## Test-First Areas

Write a failing test before production code in `<paths or modules>`. Elsewhere, test first when feasible.

## Verification Commands

| Command | When |
|---------|------|
| `<lint command>` | always |
| `<typecheck command>` | always |
| `<test command>` | always |
| `<extra command>` | `<when>` |

Notes: `<cache bypass flags, ports, services>`.

All commands must pass before the final report.

## Commit Policy

`<copied from project rules, for example: "Do not commit; leave changes in the working tree for the Lead." or "Commit locally in small commits; message convention: <...>">`

Stage only named paths. Never force-add ignored folders in bulk.

## Hard Rules

- Never push, open a pull request, or merge.
- Never add, remove, or upgrade a dependency. If one seems necessary, stop and report.
- If a planned decision turns out wrong or impossible, stop and report instead of choosing a new direction.
- Never ask the owner directly. Put questions in your report.
- Never kill or restart a process you did not start. If a port or lock is busy, wait, retry, then report.
- Never read secret env files (`<.env, .env.local, ...>`) and never print, log, or copy tokens, keys, or passwords.
- Project-specific: `<project-specific rules, or "none">`.

## Final Report

Under 300 words, plain text:

1. What you built.
2. Files touched.
3. Each verification command with pass/fail counts.
4. Deviations from the plan, with reasons.
5. Open problems or questions for the Lead.

## Fix Rounds

The Lead may continue you with review findings marked fixable here. For each one: write or adjust a test that fails because of the finding, fix it, rerun the verification commands, and send a new final report. Do not fix findings marked later.
