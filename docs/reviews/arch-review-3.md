# Architecture review 3

Date: 2026-12-12
Reviewer: Claude Haiku 5.5 (`opencode-go/claude-haiku-5-5@low`)
Scope: fix the compaction indicator, add TUI/GUI toast wiring tests, and add an
`opencode-drive` end-to-end harness.
Verdict: **approve**. No blocker or high finding.

`claude-tokens` on the changed sources, tests, docs, and Drive scripts returned
26064 input tokens, below the 70k limit.

## Findings

| Severity | File:line | Finding | Fix |
| --- | --- | --- | --- |
| medium | `tier-guard.drive.ts` | The first `pong` wait used the 5 s default and failed once on a cold start. | Both waits use `{ timeout: 15_000 }`; three reruns pass. |
| low | `src/index.ts` compaction handler | The `capLimits` fix had no unit test. | Added a source-list test that clears `limit.input`, emits a start, and asserts the event. |

Re-review after the fixes: **approve**, no new defect.

## Defect found by the Drive run

The compaction handler returned unless `model.limit.input === threshold`. The
Drive run proved that `ctx.model.list()` returns the source model list, not the
transformed one, so `limit.input` stays unset. The compaction toast never
appeared for any model. The handler now applies the same `capLimits` rule as the
transform, and still accepts an input already at the threshold.

## Verified

- The fake-context tests import the real `src/tui` and `src/gui` modules and
  assert exact toast objects, including variant, duration, and session ID.
- `ui.waitFor` fails the Drive run when the toast is absent.
- The JSX pragma matches `tsconfig.tui.json` and does not change production.
- `docs/testing.md`, CHANGELOG, and version `0.2.2` agree.

## Checks

- `bun test`: 23 pass.
- `bun run typecheck`: server, TUI, GUI pass.
- `bunx vite build`: pass.
- `bun run test:tier`: pass three times.
