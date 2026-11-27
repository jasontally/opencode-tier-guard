import { Option, Schema } from "effect"

export const SETTINGS_KEY = "settings"

export const Settings = Schema.Struct({ enabled: Schema.Boolean })
export type Settings = Schema.Schema.Type<typeof Settings>

const decodeSettings = Schema.decodeUnknownOption(Settings)

export function readSettings(value: Schema.Json | undefined): Settings {
  const decoded = decodeSettings(value)
  return Option.isNone(decoded) ? { enabled: true } : decoded.value
}
