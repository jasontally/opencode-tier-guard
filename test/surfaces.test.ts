import { describe, expect, test } from "bun:test"
import { parseCompaction } from "../src/rpc.js"
import { compactionVariant } from "../src/copy.js"
import { compaction, expectedMessage, message } from "./fixtures/compaction.js"

describe("compaction surface contract", () => {
  test("server event and toast copy agree", () => {
    expect(parseCompaction(compaction)).toEqual(compaction)
    expect(message).toBe(expectedMessage)
    expect(compactionVariant(compaction)).toBe("info")
    expect(compactionVariant({ ...compaction, outcome: "ended" })).toBe("success")
    expect(compactionVariant({ ...compaction, outcome: "failed" })).toBe("error")
  })
})
