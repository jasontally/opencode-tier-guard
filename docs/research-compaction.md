# OpenCode compaction research

Baseline: OpenCode `dc4775a64d`.

## Automatic compaction

`packages/core/src/session/compaction.ts`:

- `estimatePrompt` = the latest measured prompt (`input + cache.read +
  cache.write + output + reasoning`) plus a character estimate of messages
  after it.
- `due` fires when that total is at or above the ceiling.
- The ceiling is `window - max(15% of window, 16k)`, or `window - buffer` when
  `compaction.buffer` is configured. `inputWindow` is
  `min(limit.input, limit.context)`.
- `compaction.auto` defaults to true. `keep` defaults to 15,000 tokens.
- The runner calls `compaction.compact({ reason: "auto" })` before every step
  (`packages/core/src/session/runner/llm.ts`). It is safe mid-turn: the summary
  completes, the runner rebuilds the request, and the turn continues.
- Background precompute starts at 85% of the ceiling
  (`PRECOMPUTE_RATIO = 0.85`).
- A native compaction model, when configured, replaces a window instead of
  summarizing text.

## Why Tier Guard caps the window

OpenCode already compacts at 85% of the effective window. Tier Guard sets
`limit.input` to the model's lowest price tier and leaves `limit.context` alone.
`inputWindow` is `min(input, context)`, so the compaction ceiling drops while the
reply budget, which uses `context`, does not. Core then does all the work:

- 100k tier → `100000 - max(15000, 16000)` = 84k.
- 200k tier → 170k.
- 272k tier → 231.2k.
- 64k tier → 48k.

No plugin-owned timer, no manual `session.compact` call, no per-session state,
and no risk of compacting at the wrong moment.

The 15% margin absorbs a 22k step at windows of about 147k and above. At 100k the
margin is 16k, so a larger step can make the summary request fall back to history
without the kept tail (`compaction.ts:508-516`). That costs cache reuse, not
correctness.

The tradeoff is explicit: while enabled, the model cannot use the higher tier.
The model picker shows the capped window. `/tier` restores the source limits.

## Prior art

- `8perezm/esuyo-opencode-compaction` — fixed 256k trigger, per-session on/off,
  calls `ctx.session.compact` from `session.step.ended` and `idle`, with
  cooldowns and compaction events. Config-heavy.
- `jmrona/opencode-compaction` — threshold trigger, but waits for idle because
  mid-turn compaction cut off work in practice.
- `kylebakerio/opencode-compaction-anchor` — preserves state across compaction;
  does not choose the trigger.
- No plugin found that derives the threshold from price tiers.

Tier Guard avoids the manual-trigger pitfalls by letting the core runner decide,
using the same algorithm it already trusts.
