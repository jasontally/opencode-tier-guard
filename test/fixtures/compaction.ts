import { compactionMessage } from "../../src/copy.js"
import type { Compaction } from "../../src/rpc.js"

export const compaction: Compaction = {
  sessionID: "ses_fixture",
  model: "opencode-go/claude-haiku-5-5",
  threshold: 100_000,
  outcome: "started",
}

export const expectedMessage = "Compacting before the 100,000 token price tier."
export const message = compactionMessage(compaction)
