# Systematic Debugging

Debugging starts with reproduction and evidence.

Record expected vs actual behavior, reproduction, environment, logs, narrowed hypotheses, experiments, root cause, fix plan, and regression validation. Avoid speculative fixes before a plausible cause is supported.

## Operating Sequence

1. **Evidence:** collect logs, failures, traces, inputs, environment, recent changes, and user-visible symptoms.
2. **Reproduction:** create a repeatable failing command, test, or manual sequence with expected and actual behavior.
3. **Hypotheses:** list possible causes and what evidence would falsify each one.
4. **Narrowing strategy:** run small experiments to isolate module, data, config, timing, or dependency causes.
5. **Root cause:** explain the precise mechanism and why existing protections missed it.
6. **Fix plan:** propose the smallest safe patch, tests, and rollback.
7. **Regression validation:** rerun failing reproduction, add tests where feasible, and update `06-test-report.md`.

Direct `/debug` or `/fix-bug` calls may run stateless, but if code will change the skill should offer to create Method state first and record caveats when the user continues without artifacts.
