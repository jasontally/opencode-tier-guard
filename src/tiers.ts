import { Schema } from "effect"

/**
 * Tiers below this are skipped. A 32k cap leaves almost no room beside
 * OpenCode's 15k kept tail and 16k reserve, so compaction would run every few
 * thousand tokens. Those models are also the cheapest.
 */
export const MIN_TIER = 64_000

export const Tier = Schema.Struct({
  providerID: Schema.String,
  modelID: Schema.String,
  /** Context size at which a higher price starts. */
  threshold: Schema.Number,
})
export type Tier = Schema.Schema.Type<typeof Tier>

export interface Limits {
  readonly context: number
  readonly input?: number
}

/**
 * Returns the input limit to apply, or undefined when no cap is needed.
 *
 * The real context window stays in place. OpenCode computes its compaction
 * ceiling from `min(input, context)`, so the input cap lowers the ceiling without
 * shrinking the reply budget, which is derived from `context`.
 *
 * A model already smaller than the tier keeps its own window. A zero window
 * means unknown; the tier gives OpenCode an input limit it can compact against.
 */
export function capLimits(limits: Limits, threshold: number): { input: number } | undefined {
  if (threshold < MIN_TIER) return undefined
  if (limits.context > 0 && threshold >= limits.context) return undefined
  if (limits.input !== undefined && limits.input > 0 && limits.input <= threshold) return undefined
  return { input: threshold }
}
