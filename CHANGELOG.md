# Changelog

## 0.3.0

- Move the desktop GUI part to the OpenCode 2.6.0 Psychoscript plugin format:
  `./gui-experimental` exports `gui/plugin.toml`, and the window code is plain
  CommonJS in `gui/init.js`. The legacy prebuilt Electron CJS bundle is no
  longer supported by OpenCode 2.6.0.
- Update `@opencode/plugin` and `@opencode/schema` to 2.6.1 and require
  OpenCode `>=2.6.0 <3`. Verified on OpenCode 2.6.1 TUI and Rune Desktop: trust dialog, compaction started
  toast, and `Ctrl+K` command; compaction `ended`/`failed` Desktop toasts are
  not yet checked.
- Keep server, RPC, TUI, `/tier`, model cap, and compaction behavior.
- Use Psychoscript `I18n.Number` for the toast threshold and scope the GUI
  command RPC to the active workspace directory.
- Remove the Vite GUI build. The GUI toast and command use the Psychoscript
  `Toast`, `Command`, `Server`, and `I18n` services.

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
