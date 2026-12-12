import { Rpc } from "@opencode/plugin/rpc"
import { Option, Schema } from "effect"
import { PLUGIN_ID } from "./id.js"

export const ToggleResultSchema = Schema.Struct({
  enabled: Schema.Boolean,
  message: Schema.String,
})
export type ToggleResult = Schema.Schema.Type<typeof ToggleResultSchema>

export const CompactionSchema = Schema.Struct({
  sessionID: Schema.String,
  model: Schema.String,
  threshold: Schema.Number,
  outcome: Schema.Literals(["started", "ended", "failed"]),
})
export type Compaction = Schema.Schema.Type<typeof CompactionSchema>

const decodeToggleResult = Schema.decodeUnknownOption(ToggleResultSchema)
const decodeCompaction = Schema.decodeUnknownOption(CompactionSchema)

export const parseToggleResult = (value: unknown): ToggleResult | undefined =>
  Option.getOrUndefined(decodeToggleResult(value))

export const parseCompaction = (value: unknown): Compaction | undefined =>
  Option.getOrUndefined(decodeCompaction(value))

const ToggleJson = {
  type: "object",
  properties: {
    enabled: { type: "boolean" },
    message: { type: "string" },
  },
  required: ["enabled", "message"],
  additionalProperties: false,
} as const

const CompactionJson = {
  type: "object",
  properties: {
    sessionID: { type: "string" },
    model: { type: "string" },
    threshold: { type: "number" },
    outcome: { type: "string", enum: ["started", "ended", "failed"] },
  },
  required: ["sessionID", "model", "threshold", "outcome"],
  additionalProperties: false,
} as const

export const TierGuardRpc = Rpc.define({
  id: PLUGIN_ID,
  methods: {
    toggle: {
      input: { type: "object", additionalProperties: false },
      output: ToggleJson,
    },
  },
  events: {
    compaction: { schema: CompactionJson },
  },
})
