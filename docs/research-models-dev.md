# models.dev context price tiers

Checked on 2026-11-27 against
`https://models.dev/experimental/v2.0/api.json?type=chat`.

## Shape

```json
{
  "cost": {
    "text": {
      "input": {
        "price": 0.1,
        "overrides": [{ "when": { "context": { "gt": 100000 } }, "price": 0.5 }]
      },
      "output": {
        "price": 0.5,
        "overrides": [{ "when": { "context": { "gt": 100000 } }, "price": 2.5 }]
      }
    }
  }
}
```

- `when.context.gt` means the higher price starts above the bound. The last
  base-priced size is the bound.
- `when.context.gte` means the higher price starts at the bound. The last
  base-priced size is the bound minus one.
- Input and output can have different bounds. Tier Guard uses the lower one.
- An override below its base price is a discount, not a tier. It is ignored.
- This is the same data that turns into `context_over_200k` and context `tiers`
  in the v1 API.

## Coverage

- 976 model entries across 80 providers raise a price above a context bound.
- 964 are effective. Twelve bounds are at or above the model's own window.
- Direct providers: 122 models across `opencode`, `opencode-go`, `anthropic`,
  `openai`, `google`, `xai`, `azure`, and `amazon-bedrock`.

Lowest bound distribution:

| Bound | Models |
| --- | --- |
| 272,000 | 480 |
| 200,000 | 197 |
| 32,000 | 97 |
| 256,000 | 55 |
| 128,000 | 50 |
| 100,000 | 46 |
| 512,000 | 13 |
| 262,144 | 2 |
| other | 12 |

## 32k tier

All 97 are exactly 32,000, across 20 providers, and almost all are GLM, Doubao
Seed, or Qwen. Input jumps range from 1.33x (GLM 5.x) to 6.67x (Qwen3.7 Flash).
Most have 128k-1M windows; two GLM-4.5V entries have 64k.

Tier Guard skips these. With OpenCode's 15k kept tail and 16k reserve, a 32k cap
compacts at about 27k and leaves roughly 12k of new room. That is frequent
compaction on models whose absolute prices are already low. The 100k, 200k, and
272k tiers on capable models are the clean savings.

## Examples

| Provider/model | Bound | Input before → after |
| --- | --- | --- |
| `opencode/claude-haiku-5-5` | 100k | 0.1 → 0.5 (5x) |
| `opencode/gemini-3.1-pro` | 200k | 2 → 4 |
| `opencode/gpt-6-sol` | 272k | 2 → 4 |
| `opencode/grok-4.7` | 200k | 2 → 4 |
| `google/gemini-3.1-pro-preview` | 200k | 2 → 4 |
| `openai/gpt-5.5` | 272k | 5 → 10 |
| `xai/grok-4.7` | 200k (`gte`) | 2 → 4 |

Reproduce:

```sh
curl -sSL 'https://models.dev/experimental/v2.0/api.json?type=chat' -o /tmp/models.json
```

Then count entries whose `cost.text.input|output.overrides` contain a context
condition with a price above the base.
