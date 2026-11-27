import { Effect, Option, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { MIN_TIER, Tier } from "./tiers.js"

export const CATALOG_URL = "https://models.dev/experimental/v2.0/api.json?type=chat"
export const MAX_CATALOG_BYTES = 32 * 1024 * 1024

const ContextCondition = Schema.Struct({
  gt: Schema.optional(Schema.Number),
  gte: Schema.optional(Schema.Number),
})

const Override = Schema.Struct({
  when: Schema.optional(Schema.Record(Schema.String, Schema.Json)),
  price: Schema.optional(Schema.Number),
})
const decodeContext = Schema.decodeUnknownOption(ContextCondition)

const PriceEntry = Schema.Struct({
  price: Schema.optional(Schema.Number),
  overrides: Schema.optional(Schema.Array(Override)),
})

const SourceModel = Schema.Struct({
  id: Schema.String,
  cost: Schema.optional(
    Schema.Struct({
      text: Schema.optional(
        Schema.Struct({
          input: Schema.optional(PriceEntry),
          output: Schema.optional(PriceEntry),
        }),
      ),
    }),
  ),
})

const SourceProvider = Schema.Struct({
  models: Schema.Record(Schema.String, Schema.Json),
})

const decodeCatalog = Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.Json))
const decodeProvider = Schema.decodeUnknownOption(SourceProvider)
const decodeModel = Schema.decodeUnknownOption(SourceModel)
const decodeJson = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))

/** Lowest context bound where this side's price rises. */
function sideThreshold(entry: typeof PriceEntry.Type | undefined): number | undefined {
  const base = entry?.price
  if (base === undefined) return undefined
  const bounds = (entry?.overrides ?? []).flatMap((override) => {
    const when = override.when
    const price = override.price
    if (!when || price === undefined) return []
    // Only a pure context condition is a tier. A service-tier, region, or date
    // override applies to a different price schedule, not to the default one.
    const keys = Object.keys(when)
    if (keys.length !== 1 || keys[0] !== "context") return []
    const context = decodeContext(when.context)
    if (Option.isNone(context)) return []
    const bound = context.value.gt ?? context.value.gte
    if (bound === undefined) return []
    // `gte` starts charging at the bound; the last base-priced size is one less.
    const safe = context.value.gt === undefined ? bound - 1 : bound
    if (price <= base || safe < MIN_TIER) return []
    return [safe]
  })
  return bounds.length === 0 ? undefined : Math.min(...bounds)
}

/** Builds one cap per model from the lowest input or output price tier. */
export function extractTiers(body: unknown): Tier[] {
  const catalog = decodeCatalog(body)
  if (Option.isNone(catalog)) return []
  const tiers: Tier[] = []
  for (const [providerID, raw] of Object.entries(catalog.value)) {
    const provider = decodeProvider(raw)
    if (Option.isNone(provider)) continue
    for (const [key, entry] of Object.entries(provider.value.models)) {
      const model = decodeModel(entry)
      if (Option.isNone(model)) continue
      const text = model.value.cost?.text
      const thresholds = [sideThreshold(text?.input), sideThreshold(text?.output)].filter(
        (value): value is number => value !== undefined,
      )
      if (thresholds.length === 0) continue
      tiers.push({ providerID, modelID: model.value.id || key, threshold: Math.min(...thresholds) })
    }
  }
  return tiers
}

const readBounded = (response: HttpClientResponse.HttpClientResponse) =>
  Effect.gen(function* () {
    const parts: Uint8Array[] = []
    let size = 0
    yield* Stream.runForEach(HttpClientResponse.stream(Effect.succeed(response)), (chunk: Uint8Array) => {
      size += chunk.length
      if (size > MAX_CATALOG_BYTES) {
        return Effect.fail(new Error(`models.dev catalog exceeds ${MAX_CATALOG_BYTES} bytes`))
      }
      parts.push(chunk)
      return Effect.void
    })
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const part of parts) {
      bytes.set(part, offset)
      offset += part.length
    }
    return new TextDecoder().decode(bytes)
  })

export interface FetchInput {
  readonly source: string
  readonly userAgent: string
}

/** Downloads the catalog with a header-and-body timeout and a byte cap. */
export const fetchTiers = Effect.fn("TierGuardPlugin.fetchTiers")(function* (input: FetchInput) {
  const request = HttpClientRequest.get(input.source).pipe(
    HttpClientRequest.setHeader("accept", "application/json"),
    HttpClientRequest.setHeader("user-agent", input.userAgent),
  )
  const body = yield* Effect.gen(function* () {
    const response = yield* HttpClient.execute(request)
    if (response.status < 200 || response.status >= 300) {
      return yield* Effect.fail(new Error(`models.dev catalog returned ${response.status}`))
    }
    return yield* readBounded(response)
  }).pipe(
    Effect.provide(FetchHttpClient.layer),
    Effect.timeoutOrElse({
      duration: "20 seconds",
      orElse: () => Effect.fail(new Error("models.dev catalog request timed out")),
    }),
  )
  const decoded = decodeJson(body)
  if (Option.isNone(decoded)) return yield* Effect.fail(new Error("models.dev catalog is not valid JSON"))
  return extractTiers(decoded.value)
})

export const CatalogCache = Schema.Struct({ at: Schema.Number, tiers: Schema.Array(Tier) })
export const decodeCatalogCache = Schema.decodeUnknownOption(CatalogCache)
