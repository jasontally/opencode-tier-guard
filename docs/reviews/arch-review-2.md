# Architecture review 2

Date: 2026-12-12
Reviewer: Claude Haiku 5.5 (`opencode-go/claude-haiku-5-5@low`)
Scope: switch to OpenCode `Model.Info.cost`, compaction events, npm packaging.
Verdict at first pass: **block** for a false success toast on a failed
compaction. Re-review after the fix: **approve with findings**. No open high
finding.

`claude-tokens` could not authenticate (`ANTHROPIC_API_KEY` unavailable). The
source and test trees are about 26 KB, estimated at about 7k tokens.

## Findings

| # | Severity | File:line | Finding | Fix |
| --- | --- | --- | --- | --- |
| 1 | high | `src/index.ts`, `src/rpc.ts`, `src/copy.ts` | `ended` and `failed` both emitted `active: false`, so a failed compaction showed a success toast. | Added `outcome: "started" \\| "ended" \\| "failed"`, a failure message, and the error variant. |
| 2 | medium | `src/index.ts:127` | A model with a tier but no applied cap could still get a Tier Guard label. | Emit only when `model.limit.input === threshold`. |
| 3 | low | `src/gui.tsx:40` | The GUI repeated the variant mapping. | Uses `compactionVariant` and maps `info` to `default`. |
| 4 | low | `test/plugin.test.ts` | No test for the compaction event path or toast variants. | Added start/end/failed event test and variant assertions. |
| 5 | info | `src/index.ts:100` | End/fail without a start is dropped silently. | Correct; documented behavior. |

## Verified

- `lowestTier` reads `Model.Info.cost`, uses the base at index 0, accepts
  output-only increases, skips discounts/flat tiers/32k, and takes the lowest.
- `capLimits` sets only `limit.input`.
- Compaction events include session, model, threshold, and outcome.
- Packaging and dependency versions are correct.
- No models.dev fetch remains.

## Checks

- `bun test`: 17 pass.
- `bun run typecheck`: pass.
- `bunx vite build`: pass.
- `npm pack --dry-run`: 13 files, 7.7 kB.
