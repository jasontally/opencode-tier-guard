# Compaction surface test matrix

| Surface | Test | Asserts |
| --- | --- | --- |
| Server | `test/surfaces.test.ts`, `test/plugin.test.ts` | RPC payload, model cost cap, toggle, command |
| TUI | desktop toast | `compactionMessage` text |
| GUI | desktop toast | `compactionMessage` text |
| Mobile | core compaction row | compaction appears in the timeline |

The server and both toasts use `src/copy.ts` and the fixture in
`test/fixtures/compaction.ts`. A real app test belongs in the OpenCode app e2e
suite.
