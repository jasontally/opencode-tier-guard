# Compaction surface test matrix

| Surface | Test | Asserts |
| --- | --- | --- |
| Server | `test/surfaces.test.ts`, `test/plugin.test.ts` | RPC payload, model cost cap, toggle, command, start/end/fail |
| TUI wiring | `test/ui/toast.test.ts` | message, variant, duration, session ID, command, unload |
| GUI wiring | `test/gui/toast.test.ts` | Psychoscript window half: event prefix, variant mapping, command, failure toast |
| Real TUI | external `opencode-drive` harness | the compaction toast appears in a launched OpenCode TUI |
| Mobile | core compaction row | compaction appears in the timeline |

The server and both toasts use `src/copy.ts` and the fixture in
`test/fixtures/compaction.ts`.

The Drive harness caught one defect. `ctx.model.list()` returns the source model
list, not the transformed one, so `limit.input` never carries the applied cap.
The compaction handler now applies the same `capLimits` rule as the transform
instead of reading `limit.input` back.

The GUI unit tests use a stub of the Psychoscript services. Before a release that
changes the GUI, run one live OpenCode 2.6.0 Desktop check: the command and the
compaction toast.

A real app test belongs in the OpenCode app e2e suite. The Drive harness needs
`opencode-drive` and `effect@4.0.1` in its own tool package; do not add Drive to
the plugin dependencies.
