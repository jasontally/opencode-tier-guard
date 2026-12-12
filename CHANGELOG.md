# Changelog

## 0.2.2

- Fix the compaction toast for models whose source limit has no input cap. The
  event now follows the same `capLimits` rule as the model transform.
- Add TUI and GUI toast wiring tests and an `opencode-drive` end-to-end check.

## 0.2.1

- Publish the release to npm. No behaviour change since 0.2.0.

## 0.2.0

- Use OpenCode's processed `Model.Info.cost` tiers instead of fetching
  models.dev a second time.
- Add `session.compaction` RPC events and TUI/desktop toasts.
- Add npm packaging metadata and update to OpenCode plugin/schema 2.5.1.
