# Architecture review 7

Date: 2026-12-17
Reviewer: Claude Haiku 5.5 (`opencode-go/claude-haiku-5-5@low`)
Scope: OpenCode 2.6.1 dependency bump, live 2.6.1 verification, and review
against the core-plugin research corpus (`docs/core-plugins/aspects.md` and
`standards.md` in `/home/jtally/opencode`).

Verdict: **approve with findings**. No blocker or high finding.

## Findings

| Severity | Location | Finding | Resolution |
| --- | --- | --- | --- |
| low | `CHANGELOG.md` 0.3.0 | "Verified on 2.6.1 TUI and Rune Desktop" was too broad; the compaction `ended`/`failed` Desktop toasts were not checked. | Changelog now lists the checked paths and names the unchecked toasts. |
| medium (open) | Release gate | Desktop `ended` and `failed` compaction toasts are not verified on 2.6.1. The `started` toast and `Ctrl+K` command are verified. | Run before tagging, or accept in writing. No blocker or high finding. |

## Core-plugin corpus check

- A1/A2/B2/F1/K2/L2: README deviations match the corpus.
- C1/C3/E1: `active` Map is inside plugin setup closure, not module level.
- D9: compaction driven by event subscription; no polling added.
- H6: caught causes are logged through `warning`.
- L1: tests cover new directory option and `I18n.Number`.
- L9: no new dependency; only `@opencode/*` bumped.
- L12: this review record.

## 2.6.1 verification

- `@opencode/plugin` and `@opencode/schema` 2.6.1; engines `>=2.6.0 <3`.
- `bun test`: 26 pass; `bun run typecheck`: pass.
- TUI Drive `test:tier` on 2.6.1: exit 0.
- Rune Desktop 2.6.1: trust dialog, compaction `started` toast with
  `100,000`, `Ctrl+K` palette `Tier Guard` command shows disabled toast.
- Core review tokens: 27,362 input tokens for the compared files plus corpus.
