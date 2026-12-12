import type { Compaction } from "./rpc.js"

export function compactionMessage(compaction: Compaction): string {
  if (compaction.outcome === "started") {
    return `Compacting before the ${compaction.threshold.toLocaleString("en-US")} token price tier.`
  }
  if (compaction.outcome === "failed") return "Early compaction failed."
  return "Early compaction finished."
}

export function compactionVariant(compaction: Compaction): "info" | "success" | "error" {
  if (compaction.outcome === "started") return "info"
  if (compaction.outcome === "failed") return "error"
  return "success"
}
