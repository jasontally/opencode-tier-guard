import { Rpc } from "@opencode/plugin/rpc"
import { Option, Schema } from "effect"
import { PLUGIN_ID } from "./id.js"

export const ToggleResultSchema = Schema.Struct({
  enabled: Schema.Boolean,
  message: Schema.String,
})
export type ToggleResult = Schema.Schema.Type<typeof ToggleResultSchema>

const decodeToggleResult = Schema.decodeUnknownOption(ToggleResultSchema)

export const parseToggleResult = (value: unknown): ToggleResult | undefined =>
  Option.getOrUndefined(decodeToggleResult(value))

const ToggleJson = {
  type: "object",
  properties: {
    enabled: { type: "boolean" },
    message: { type: "string" },
  },
  required: ["enabled", "message"],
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
  events: {},
})
