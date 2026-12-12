/**
 * Tiers below this are skipped. A 32k cap leaves almost no room beside
 * OpenCode's 15k kept tail and 16k reserve, so compaction would run too often.
 */
export const MIN_TIER = 64_000

export interface CostEntry {
  readonly tier?: { readonly type: "context"; readonly size: number }
  readonly input: number
  readonly output: number
}

export interface Limits {
  readonly context: number
  readonly input?: number
}

/** Lowest context tier whose input or output price is higher than the base. */
export function lowestTier(cost: readonly CostEntry[]): number | undefined {
  const base = cost[0]
  if (!base) return undefined
  let lowest: number | undefined
  for (const entry of cost.slice(1)) {
    if (entry.tier?.type !== "context") continue
    if (entry.tier.size < MIN_TIER) continue
    if (entry.input <= base.input && entry.output <= base.output) continue
    lowest = lowest === undefined ? entry.tier.size : Math.min(lowest, entry.tier.size)
  }
  return lowest
}

/**
 * Returns the input limit to apply, or undefined when no cap is needed.
 *
 * The real context window stays in place. OpenCode computes its compaction
 * ceiling from `min(input, context)`, so the input cap lowers the ceiling
 * without shrinking the reply budget, which is derived from `context`.
 */
export function capLimits(limits: Limits, threshold: number): { input: number } | undefined {
  if (threshold < MIN_TIER) return undefined
  if (limits.context > 0 && threshold >= limits.context) return undefined
  if (limits.input !== undefined && limits.input > 0 && limits.input <= threshold) return undefined
  return { input: threshold }
}
