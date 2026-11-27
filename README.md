# Tier Guard

An OpenCode V2 plugin that compacts a session before the model moves into a
higher context-price tier.

Examples: Claude Haiku 5.5 costs 5x more above 100k tokens. Gemini 3.1 Pro doubles
above 200k. GPT-6.x doubles above 272k. Tier Guard lowers the model's effective
input ceiling to that tier, so OpenCode's own automatic compaction runs at 85% of
it.

- 100k tier → compacts at about 84k.
- 200k tier → compacts at about 170k.
- 272k tier → compacts at about 231k.

No configuration. One global command: `/tier`.

## How it works

1. Reads `cost.text.input|output.overrides` from the models.dev v2 catalog.
2. Keeps the lowest context bound where a price rises. Discounts, flat prices,
   and bounds below 64k are ignored.
3. Sets `model.limit.input` to that bound. The real context window stays in
   place, so the reply budget, which OpenCode derives from `limit.context`, is
   unchanged. Only the prompt ceiling moves.
4. OpenCode's own auto-compaction triggers at
   `min(input, context) - max(15%, 16k)`, summarizes, and continues the turn.
5. `/tier` disables the caps and restores the source limits, or enables them
   again. State persists in plugin storage.

Tier Guard never calls the model or compacts by itself. It only changes the
limit that the core compaction policy already reads.

## Command

| State | Action |
| --- | --- |
| Enabled | Disable Tier Guard for every session; restore real windows |
| Disabled | Enable Tier Guard for every session; apply caps |

It is enabled on load. There is no per-session state and no config file. The TUI
shows a toast after each toggle; the desktop GUI shows the same toast.

## Data

- 976 model entries across 80 providers have a price tier.
- 964 are effective; 12 bounds are at or above the model's own window.
- 42 DigitalOcean overrides combine a context bound with `service_tier`; Tier
  Guard ignores them because they do not describe the default price.
- 122 are on direct providers: `opencode`, `opencode-go`, `anthropic`, `openai`,
  `google`, `xai`, `azure`, `amazon-bedrock`.
- The 32k tier (97 models, mostly GLM, Doubao, and Qwen) is skipped on purpose.
  A 32k cap leaves little room beside the 15k kept tail, so it compacts too
  often for the savings.

See [`docs/research-models-dev.md`](docs/research-models-dev.md) and
[`docs/research-compaction.md`](docs/research-compaction.md).

## Install

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/home/me/opencode-tier-guard"]
}
```

Build the GUI bundle with `bun run build:gui` for a local checkout.

## Verified live

On 2026-11-27, Tier Guard capped `opencode-go/claude-haiku-5-5` at a 100,000
input limit. A Haiku 5.5 session grew to 88,095 measured prompt tokens. The next
step compacted before dispatch:

- compaction request: 52,346 tokens, below the 100k tier
- next prompt after compaction: 15,841 tokens
- no request used the 5x tier

The compaction happened at the start of the next step, which is how OpenCode's
auto policy works. A turn that ends above the ceiling compacts before its next
prompt, not after it goes idle.

## Limits

- Tier Guard relies on OpenCode automatic compaction. With
  `compaction.auto` off, no early compaction happens, the input cap does not
  stop the provider request, and the higher tier still applies. Keep automatic
  compaction on.
- While enabled, the model picker still shows the real context window. The input
  cap is enforced by the compaction ceiling, not by the display. `/tier`
  restores the source input limit.
- At a 100k tier the reserve is 16k, below OpenCode's measured 22k p99 step
  growth. A large step can make the summary request fall back to sending history
  without the kept tail. The live test hit this: the 88k session compacted with a
  52k summary request. That costs cache reuse, not correctness.
- A 64k tier compacts at 48k and keeps up to 15k, so it can compact every one or
  two steps. That is a real cost; the 32k tiers are skipped for the same reason.
- TypeScript is pinned to `7.1.0-beta`; the package does not rely on its
  compiler API.
- A model whose real window is already below the tier is not changed.
- An unknown window is set to the tier, which gives compaction a target.
- A tier with `gte` is treated as one token below the bound, because the higher
  price starts at the bound.
- The catalog is cached for 24 hours and retried every 5 minutes after a
  failure.
- Disabling restores limits through the model transform; a session that already
  compacted keeps its summary.

## Standards

The server part follows the core plugin standards in the OpenCode repository.
Deviations:

- `A2` does not apply: this package is not registered in the core
  `internal.ts` list.
- `B2`: the ID is `jasontally.model.tier-guard`, not `opencode.*`, until it
  moves into core. The ID is stable API; the move adds an alias.
- `F1` does not apply: the product deliberately reads no config. There are no
  options to observe.
- `K2` does not apply: the settings write happens before the only yield in the
  toggle, so a fast double press cannot apply two opposite transitions.
- `L2` does not apply: the core test fixtures are not published.
- The GUI part is experimental and ships as a prebuilt CommonJS bundle.

## Develop

```sh
bun install
bun test
bun run typecheck
bun run build:gui
```
