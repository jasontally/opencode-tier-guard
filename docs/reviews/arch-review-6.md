# Architecture review 6

Date: 2026-12-17
Reviewer: Claude Haiku 5.5 (`opencode-go/claude-haiku-5-5@low`)
Scope: Fixes found during live OpenCode 2.6.0 Rune Desktop checks of the
Psychoscript GUI.

Verdict: **approve with findings**. No blocker or high finding remains.

## Findings

| Severity | Location | Finding | Resolution |
| --- | --- | --- | --- |
| high | `gui/lib.js` | Rune `toLocaleString("en-US")` rendered `100000` in the toast instead of `100,000`. | `formatCount` accepts a formatter; `gui/init.js` passes `I18n.Number(value)`; regex fallback remains. |
| high | `gui/init.js` | Desktop `Server.RpcAsync` without a directory could hit another location's plugin instance, so the GUI command could toggle a stale in-memory settings copy. | `currentDirectory()` uses `Sessions.Routed()?.directory` or `Composer.Directory()`; RPC calls pass `{ directory }`. |
| low | `gui/init.js` | Throwing `new Error` plus `instanceof Error` depends on `Error`; replaced with `{ message }` and `lib.errorMessage`. | Fixed. |
| low | `test/gui/plugin.test.ts` | Capability check was a no-op. | Checks schema enum for each capability. |
| low | `gui/lib.js` | Regex fallback and `errorMessage` branches have no direct unit test. | Accepted low; production passes `I18n.Number` and error paths are covered in live check plan. |
| low | `gui/init.js` | `Server.OnEvent` events are not filtered by location. | Accepted low; RPC is directory scoped. |

## Verified live on OpenCode 2.6.0 Rune Desktop

- Trust dialog showed `Tier Guard 0.3.0`, package source, and `server-write`.
- Compaction toast showed `Compacting before the 100,000 token price tier.`
  after the `I18n.Number` fix.
- `Ctrl+K` palette listed `Tier Guard` (`tier-guard.toggle`); running it
  showed `Tier Guard disabled. Original context limits restored.`

## Checks

- `bun test`: 26 pass, 0 fail.
- `bun run typecheck`: pass.
- TUI Drive `test:tier`: pass.
