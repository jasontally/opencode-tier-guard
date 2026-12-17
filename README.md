# Tier Guard

[![npm version](https://img.shields.io/npm/v/opencode-tier-guard?label=npm)](https://www.npmjs.com/package/opencode-tier-guard)
[![npm downloads](https://img.shields.io/npm/dm/opencode-tier-guard?label=downloads%2Fmonth)](https://www.npmjs.com/package/opencode-tier-guard)
[![license](https://img.shields.io/npm/l/opencode-tier-guard)](https://github.com/jasontally/opencode-tier-guard/blob/main/LICENSE)

An OpenCode V2 plugin that compacts a session before the model moves into a
higher context-price tier.

Examples: Claude Haiku 5.5 costs 5x more above 100k tokens. Gemini 3.1 Pro doubles
above 200k. GPT-6.x doubles above 272k. Tier Guard lowers the model's effective
input ceiling to that tier, so OpenCode's own automatic compaction runs at 85%
of it.

- 100k tier → compacts at about 84k.
- 200k tier → compacts at about 170k.
- 272k tier → compacts at about 231k.

No configuration. One global command: `/tier`.

## How it works

1. Reads the context tiers that OpenCode already derives from models.dev and
   exposes as `Model.Info.cost`.
2. Keeps the lowest context tier where input or output price rises. Discounts,
   flat tiers, and bounds below 64k are ignored.
3. Sets `model.limit.input` to that bound. `limit.context` stays real, so the
   reply budget is unchanged.
4. OpenCode's own auto-compaction triggers at
   `min(input, context) - max(15%, 16k)`, summarizes, and continues the turn.
5. `/tier` disables the caps and restores the source limits, or enables them
   again. State persists in plugin storage.

Tier Guard does not fetch models.dev itself. It uses the catalog OpenCode has
already processed. There is no refresh loop and no extra network request.

## Command

`/tier` is a server command, so every client, including the mobile app, lists it.
It is global and takes no arguments. It is enabled on load. Disabling restores
source limits; enabling applies them again.

## Indication

When a session on a tier-capped model starts compacting, Tier Guard emits a
`compaction` RPC event. The TUI and desktop GUI show a toast:

> Compacting before the 100,000 token price tier.

The mobile client shows the core compaction row in the session timeline. Tier
Guard does not write the session title, so it cannot collide with Peak Pause.

## Data

Tier Guard uses OpenCode's `Model.Info.cost` tiers, which come from models.dev.
`docs/research-models-dev.md` records the source data. The 32k tier is skipped
because it leaves too little room beside OpenCode's 15k kept tail and 16k
reserve.

## Install

From npm, after publishing:

```sh
opencode plugin add opencode-tier-guard
```

From GitHub:

```sh
opencode plugin add github:jasontally/opencode-tier-guard#main
```

From a local checkout, add its absolute path to `plugins` and run
`bun install`.

Tier Guard 0.3.0 requires OpenCode 2.6.0 or later.

## Limits

- Tier Guard relies on OpenCode automatic compaction. With `compaction.auto` off,
  no early compaction happens and the higher tier still applies.
- At a 100k tier the reserve is 16k, below OpenCode's measured 22k p99 step
  growth. A large step can make the summary request fall back to history without
  the kept tail. That costs cache reuse, not correctness.
- A 64k tier compacts at 48k and can run often.
- A model whose real window is already below the tier is not changed.
- Only a price increase counts. A discount tier is ignored.
- The TUI/desktop toast is client UI. Mobile relies on the core compaction row.

## Standards

Deviations:

- `A2` does not apply: this package is not registered in the core
  `internal.ts` list.
- `B2`: the ID is `jasontally.model.tier-guard`, not `opencode.*`, until it
  moves into core. The ID is stable API; the move adds an alias.
- `F1` does not apply: the plugin reads no config by design.
- `K2` does not apply: one settings write and one model reload per toggle.
- `L2` does not apply: the core test fixtures are not published.
- The GUI part is experimental Psychoscript JavaScript in `gui/` with a
  `plugin.toml` manifest. It runs outside the core server-plugin contract and
  requires OpenCode 2.6.0 or later.

## Develop

```sh
bun install
bun test
bun run typecheck
```
