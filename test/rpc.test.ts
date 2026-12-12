import { describe, expect, test } from "bun:test"
import { parseCompaction, parseToggleResult } from "../src/rpc.js"

describe("RPC decoding", () => {
  test("decodes toggle and compaction payloads", () => {
    expect(parseToggleResult({ enabled: true, message: "on" })).toEqual({ enabled: true, message: "on" })
    expect(parseCompaction({ sessionID: "s", model: "p/m", threshold: 100_000, outcome: "started" })).toEqual({
      sessionID: "s",
      model: "p/m",
      threshold: 100_000,
      outcome: "started",
    })
  })

  test("rejects malformed payloads", () => {
    expect(parseToggleResult({ enabled: "yes" })).toBeUndefined()
    expect(parseCompaction({ outcome: "maybe" })).toBeUndefined()
  })
})
