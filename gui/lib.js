const RPC_ID = "jasontally.model.tier-guard"
const COMPACTION_EVENT = `rpc.${RPC_ID}.compaction`

function parseToggleResult(value) {
  if (!value || typeof value !== "object" || typeof value.enabled !== "boolean" || typeof value.message !== "string") {
    return undefined
  }
  return { enabled: value.enabled, message: value.message }
}

function parseCompaction(value) {
  if (
    !value ||
    typeof value !== "object" ||
    typeof value.sessionID !== "string" ||
    typeof value.model !== "string" ||
    typeof value.threshold !== "number" ||
    !["started", "ended", "failed"].includes(value.outcome)
  ) {
    return undefined
  }
  return {
    sessionID: value.sessionID,
    model: value.model,
    threshold: value.threshold,
    outcome: value.outcome,
  }
}

function formatCount(value, format) {
  if (typeof format === "function") return format(value)
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

function compactionMessage(compaction, format) {
  if (compaction.outcome === "started") {
    return `Compacting before the ${formatCount(compaction.threshold, format)} token price tier.`
  }
  if (compaction.outcome === "failed") return "Early compaction failed."
  return "Early compaction finished."
}

function errorMessage(error, fallback) {
  if (error && typeof error === "object" && typeof error.message === "string" && error.message !== "") {
    return error.message
  }
  if (typeof error === "string" && error !== "") return error
  return fallback
}

function compactionVariant(compaction) {
  if (compaction.outcome === "started") return "info"
  if (compaction.outcome === "failed") return "error"
  return "success"
}

module.exports = {
  RPC_ID,
  COMPACTION_EVENT,
  parseToggleResult,
  parseCompaction,
  compactionMessage,
  compactionVariant,
  errorMessage,
}
