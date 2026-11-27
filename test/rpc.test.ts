import { describe, expect, test } from "bun:test"
import { parseToggleResult } from "../src/rpc.js"

describe("parseToggleResult", () => {
  test("accepts a valid result", () => {
    expect(parseToggleResult({ enabled: true, message: "on" })).toEqual({ enabled: true, message: "on" })
  })

  test("rejects a malformed result", () => {
    expect(parseToggleResult({ enabled: "yes" })).toBeUndefined()
    expect(parseToggleResult(undefined)).toBeUndefined()
  })
})
