import { describe, expect, test } from "bun:test"
import { MIN_TIER, capLimits, lowestTier } from "../src/tiers.js"

const base = { input: 1, output: 2 }

describe("lowestTier", () => {
  test("finds the lowest context tier with a price increase", () => {
    expect(
      lowestTier([
        base,
        { tier: { type: "context", size: 200_000 }, input: 2, output: 4 },
        { tier: { type: "context", size: 100_000 }, input: 1.5, output: 2 },
      ]),
    ).toBe(100_000)
  })

  test("accepts an output-only increase", () => {
    expect(lowestTier([base, { tier: { type: "context", size: 100_000 }, input: 1, output: 4 }])).toBe(100_000)
  })

  test("ignores discounts, flat tiers, non-context tiers, and tiny tiers", () => {
    expect(lowestTier([base, { tier: { type: "context", size: 100_000 }, input: 0.5, output: 1 }])).toBeUndefined()
    expect(lowestTier([base, { tier: { type: "context", size: 100_000 }, input: 1, output: 2 }])).toBeUndefined()
    expect(lowestTier([base, { tier: { type: "context", size: 32_000 }, input: 2, output: 4 }])).toBeUndefined()
  })
})

describe("capLimits", () => {
  test("caps the input limit and leaves the context window alone", () => {
    expect(capLimits({ context: 1_000_000 }, 200_000)).toEqual({ input: 200_000 })
    expect(capLimits({ context: 1_000_000, input: 900_000 }, 200_000)).toEqual({ input: 200_000 })
  })

  test("does nothing when the input limit is already below the tier", () => {
    expect(capLimits({ context: 1_000_000, input: 150_000 }, 200_000)).toBeUndefined()
  })

  test("does nothing when the real window is already below the tier", () => {
    expect(capLimits({ context: 128_000 }, 200_000)).toBeUndefined()
    expect(capLimits({ context: 200_000 }, 200_000)).toBeUndefined()
  })

  test("gives an unknown window a compaction target", () => {
    expect(capLimits({ context: 0 }, 200_000)).toEqual({ input: 200_000 })
  })

  test("skips tiers below the floor", () => {
    expect(MIN_TIER).toBe(64_000)
    expect(capLimits({ context: 1_000_000 }, 32_000)).toBeUndefined()
  })
})
