# Architecture review 1

Date: 2026-11-27
Reviewer: Claude Haiku 5.5 (`opencode-go/claude-haiku-5-5#low`)
Scope: first Tier Guard implementation.
Verdict: **approve with findings**. No blocker or high finding. Medium findings
are fixed in this change.

## Verified in OpenCode source

- `calculateCeiling` reads `min(limit.input, limit.context)`
  (`packages/core/src/session/compaction.ts:1135-1158`), and the runner calls
  `compact({ reason: "auto" })` before every step
  (`packages/core/src/session/runner/llm.ts:242`). Capping the input limit lowers
  the compaction ceiling.
- The model transform rebuilds from source state on reload, so `/tier` off
  restores the source limits.
- The summary request stays below the tier: `fit = max(budget, window - 16k)`.
- A local plugin is loaded through its default export with `id` and `effect`
  (`packages/core/src/plugin/module.ts:182-200`).

## Medium findings and fixes

| # | File:line | Finding | Fix |
| --- | --- | --- | --- |
| M1 | `src/tiers.ts:31` | Capping `limit.context` also lowered the reply output budget. | Cap `limit.input` only. `inputWindow` still drops; `outputLimit` keeps the real context. Tests updated. |
| M2 | `README.md:10` | The 15% margin only absorbs a 22k step above ~147k. At 100k it is 16k. | Documented: a large step can skip the kept tail, which costs cache reuse, not correctness. |
| M3 | `README.md:66` | The README claimed the request stops at the capped window when auto compaction is off. | Corrected: no early compaction happens; the higher tier still applies. |
| M4 | `test/` | Missing failure, disabled-load, RPC decode, and output-wins tests. | Added: setup failure, persisted disabled start, `parseToggleResult`, output-bound-wins, and the input-only cap. |
| M5 | `docs/reviews/` | No review record. | This file. |

## Low findings

| # | Finding | Status |
| --- | --- | --- |
| L-a | Toggle was not serialized. | Settings are written before the first yield. |
| L-b | One refresh defect ended the loop. | The catch is inside the loop. |
| L-c | Fetch failure logged no cause. | `Effect.result` logs the cause. |
| L-d | UI decode failure had no detail. | The toast falls back to a generic message; not logged. |
| L-e | G2 user agent copied from core. | Comment added at the call site. |
| L-f | F1 rationale was wrong. | README says the plugin reads no config by design. |
| L-g | Inline type imports. | Split into `import type`. |
| L-h | Unnamed poll loop. | Named `TierGuardPlugin.loop`. |
| L-i | An input limit below the tier still changed context. | No effect with the input-only cap. |
| L-j | Tier counts unverified in the review. | Reproduced locally: 976 entries, 80 providers, 964 effective. |
| L-k | 100k tier arithmetic. | Corrected to 84k. |
| L-l | 64k tiers compact often. | Documented. |
| L-m | Linear tier scan. | Indexed with a `Map`. |
| L-n | Offline first run message was misleading. | Message now says it is waiting for the catalog. |
| L-o | TypeScript prerelease pin. | Pinned exactly and noted in README. |

## Checks

- `bun test`: 16 pass.
- `bun run typecheck`: server, TUI, and GUI pass.
- `bunx vite build`: GUI bundle builds.
- No open blocker or high finding.
