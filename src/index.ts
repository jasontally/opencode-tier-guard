import { define } from "@opencode/plugin/effect/plugin"
import { Cause, Clock, Duration, Effect, Option, Result } from "effect"
import { Session } from "@opencode/schema/session"
import { CATALOG_URL, decodeCatalogCache, fetchTiers } from "./catalog.js"
import { PLUGIN_ID } from "./id.js"
import { TierGuardRpc } from "./rpc.js"
import { readSettings, SETTINGS_KEY } from "./store.js"
import type { Settings } from "./store.js"
import { capLimits, type Tier } from "./tiers.js"

const CATALOG_KEY = "catalog"
const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const RETRY_MS = 5 * 60 * 1000
const POLL_MS = 5 * 60 * 1000

const warning = (message: string) => (cause: Cause.Cause<unknown>) =>
  Cause.hasInterrupts(cause) ? Effect.interrupt : Effect.logWarning(message, { cause })

export const Plugin = define({
  id: PLUGIN_ID,
  effect: Effect.fn("TierGuardPlugin")(function* (ctx) {
    let settings: Settings = readSettings(undefined)
    let tiers: readonly Tier[] = []
    let fetchedAt = 0
    let attemptedAt = 0
    const tierMap = new Map<string, Tier>()

    // App.useragent is a core-only helper; copy its format for the catalog request.
    const userAgent = `opencode/${ctx.app.channel}/${ctx.app.version}/${ctx.app.name}`

    const indexTiers = (next: readonly Tier[]) => {
      tiers = next
      tierMap.clear()
      for (const tier of next) tierMap.set(`${tier.providerID}/${tier.modelID}`, tier)
    }

    const findTier = (providerID: string, modelID: string) => tierMap.get(`${providerID}/${modelID}`)

    const effectiveCap = (model: { providerID: string; modelID: string; limit: { context: number; input?: number } }) => {
      const tier = findTier(model.providerID, model.modelID)
      return tier ? capLimits(model.limit, tier.threshold) : undefined
    }

    const adoptCatalog = Effect.fn("TierGuardPlugin.adoptCatalog")(function* () {
      const cached = decodeCatalogCache(yield* ctx.storage.get(CATALOG_KEY))
      if (Option.isSome(cached)) {
        indexTiers(cached.value.tiers)
        fetchedAt = cached.value.at
      }
    })

    const refresh = Effect.fn("TierGuardPlugin.refresh")(function* () {
      const now = yield* Clock.currentTimeMillis
      if (now - fetchedAt < CACHE_TTL_MS) return
      if (now - attemptedAt < RETRY_MS) return
      attemptedAt = now
      const next = yield* fetchTiers({ source: CATALOG_URL, userAgent }).pipe(Effect.result)
      if (Result.isFailure(next)) {
        yield* Effect.logWarning("cannot refresh the models.dev catalog; keeping the previous tiers", {
          cause: next.failure,
        })
        return
      }
      if (next.success.length === 0) {
        yield* Effect.logWarning("models.dev returned no context tiers; keeping the previous tiers")
        return
      }
      indexTiers(next.success)
      fetchedAt = now
      yield* ctx.storage
        .set(CATALOG_KEY, { at: fetchedAt, tiers })
        .pipe(Effect.catchCause(warning("failed to cache the models.dev catalog")))
      if (settings.enabled) yield* ctx.model.reload()
    })

    const toggle = Effect.fn("TierGuardPlugin.toggle")(function* () {
      const enabling = !settings.enabled
      settings = { enabled: enabling }
      yield* ctx.storage.set(SETTINGS_KEY, { enabled: enabling })
      let capped = 0
      let listFailed = false
      if (enabling) {
        const listed = yield* ctx.model.list().pipe(Effect.result)
        if (Result.isSuccess(listed)) {
          capped = listed.success.data.filter((model) => effectiveCap(model) !== undefined).length
        } else {
          listFailed = true
          yield* Effect.logWarning("cannot count capped models", { cause: listed.failure })
        }
      }
      yield* ctx.model.reload()
      const message = enabling
        ? listFailed
          ? "Tier Guard enabled. The model list could not be read for a count."
          : capped > 0
            ? `Tier Guard enabled. ${capped} model${capped === 1 ? "" : "s"} now compact before a higher price tier.`
            : "Tier Guard enabled. Waiting for the models.dev catalog, or no loaded model has a tier."
        : "Tier Guard disabled. Original context limits restored."
      yield* Effect.logInfo("Tier Guard toggled", { enabled: enabling, capped })
      return { enabled: enabling, message }
    })

    yield* adoptCatalog()
    settings = readSettings(yield* ctx.storage.get(SETTINGS_KEY))

    yield* ctx.model.transform((editor) => {
      if (!settings.enabled) return
      for (const model of editor.list()) {
        const capped = effectiveCap(model)
        if (!capped) continue
        model.limit.input = capped.input
      }
    }).pipe(Effect.orDie)

    yield* ctx.rpc
      .register(TierGuardRpc, {
        toggle: () => toggle(),
      })
      .pipe(Effect.orDie)

    yield* ctx.command
      .transform((editor) => {
        editor.add({
          name: "tier",
          description: "Toggle Tier Guard on or off for every session",
          execute: ({ sessionID }) =>
            Effect.gen(function* () {
              const result = yield* toggle()
              yield* ctx.session
                .synthetic({
                  sessionID: Session.ID.make(sessionID),
                  text: result.message,
                  resume: false,
                  metadata: { source: "tier-guard" },
                })
                .pipe(Effect.catchCause(warning("failed to report the Tier Guard command")))
            }),
        })
      })
      .pipe(Effect.orDie)

    yield* Effect.logInfo("Tier Guard loaded", {
      enabled: settings.enabled,
      tiers: tiers.length,
    })

    yield* refresh().pipe(
      Effect.catchCause(warning("Tier Guard initial catalog refresh failed")),
      Effect.forkScoped({ startImmediately: true }),
    )

    const loop = Effect.fn("TierGuardPlugin.loop")(function* () {
      while (true) {
        yield* Effect.sleep(Duration.millis(POLL_MS))
        yield* refresh().pipe(Effect.catchCause(warning("Tier Guard refresh failed")))
      }
    })
    yield* loop().pipe(Effect.forkScoped({ startImmediately: true }))
  }),
})

export default Plugin
