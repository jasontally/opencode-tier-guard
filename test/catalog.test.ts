import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"
import { extractTiers, fetchTiers } from "../src/catalog.js"

const body = {
  p: {
    models: {
      m: {
        id: "m",
        cost: {
          text: {
            input: {
              price: 1,
              overrides: [
                { when: { context: { gt: 200_000 } }, price: 2 },
                { when: { context: { gt: 100_000 } }, price: 1.5 },
              ],
            },
            output: { price: 5, overrides: [{ when: { context: { gte: 150_000 } }, price: 10 }] },
          },
        },
      },
      discount: {
        id: "discount",
        cost: {
          text: {
            input: { price: 2, overrides: [{ when: { context: { gt: 100_000 } }, price: 1 }] },
          },
        },
      },
      tiny: {
        id: "tiny",
        cost: {
          text: {
            input: { price: 1, overrides: [{ when: { context: { gt: 32_000 } }, price: 4 }] },
          },
        },
      },
      flat: { id: "flat", cost: { text: { input: { price: 1 } } } },
      out: {
        id: "out",
        cost: {
          text: {
            input: { price: 1, overrides: [{ when: { context: { gt: 200_000 } }, price: 2 }] },
            output: { price: 5, overrides: [{ when: { context: { gt: 80_000 } }, price: 10 }] },
          },
        },
      },
      exact: {
        id: "exact",
        limit: { context: 200_000 },
        cost: {
          text: { input: { price: 1, overrides: [{ when: { context: { gte: 200_000 } }, price: 2 }] } },
        },
      },
      service: {
        id: "service",
        cost: {
          text: {
            input: {
              price: 1,
              overrides: [
                { when: { context: { gt: 100_000 }, service_tier: { equals: "priority" } }, price: 2 },
              ],
            },
          },
        },
      },
      broken: "not a model",
    },
  },
  none: {},
}

describe("extractTiers", () => {
  test("takes the lowest input or output price tier", () => {
    expect(extractTiers(body)).toEqual([
      { providerID: "p", modelID: "m", threshold: 100_000 },
      { providerID: "p", modelID: "out", threshold: 80_000 },
      { providerID: "p", modelID: "exact", threshold: 199_999 },
    ])
  })

  test("ignores discounts, flat prices, and tiers below the floor", () => {
    const tiers = extractTiers(body)
    expect(tiers.map((tier) => tier.modelID)).toEqual(["m", "out", "exact"])
  })

  test("survives a malformed catalog", () => {
    expect(extractTiers("nope")).toEqual([])
    expect(extractTiers({ p: 42 })).toEqual([])
  })
})

describe("fetchTiers", () => {
  test("decodes a response through the Effect HTTP client", async () => {
    const fake = (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch
    const tiers = await Effect.runPromise(
      fetchTiers({ source: "https://example.test/catalog.json", userAgent: "test" }).pipe(
        Effect.provideService(FetchHttpClient.Fetch, fake),
      ),
    )
    expect(tiers).toHaveLength(3)
  })

  test("fails on an error status", async () => {
    const fake = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch
    const failed = Effect.runPromise(
      fetchTiers({ source: "https://example.test/catalog.json", userAgent: "test" }).pipe(
        Effect.provideService(FetchHttpClient.Fetch, fake),
      ),
    )
    await expect(failed).rejects.toThrow("503")
  })
})
