import { define } from "@opencode/plugin/effect/plugin"
import { Session } from "@opencode/schema/session"
import { Cause, Effect, Option, Result, Stream } from "effect"
import { PLUGIN_ID } from "./id.js"
import { TierGuardRpc } from "./rpc.js"
import { readSettings, SETTINGS_KEY, type Settings } from "./store.js"
import { capLimits, lowestTier } from "./tiers.js"

const warning = (message: string) => (cause: Cause.Cause<unknown>) =>
  Cause.hasInterrupts(cause) ? Effect.interrupt : Effect.logWarning(message, { cause })

export const Plugin = define({
  id: PLUGIN_ID,
  effect: Effect.fn("TierGuardPlugin")(function* (ctx) {
    let settings: Settings = readSettings(undefined)

    const effectiveCap = (model: {
      limit: { context: number; input?: number }
      cost: readonly { tier?: { type: "context"; size: number }; input: number; output: number }[]
    }) => {
      const tier = lowestTier(model.cost)
      return tier === undefined ? undefined : capLimits(model.limit, tier)
    }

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
            : "Tier Guard enabled. No loaded model has a context price tier to guard."
        : "Tier Guard disabled. Original context limits restored."
      yield* Effect.logInfo("Tier Guard toggled", { enabled: enabling, capped })
      return { enabled: enabling, message }
    })

    settings = readSettings(yield* ctx.storage.get(SETTINGS_KEY))

    yield* ctx.model.transform((editor) => {
      if (!settings.enabled) return
      for (const model of editor.list()) {
        // OpenCode already maps models.dev context overrides into Model.Info.cost.
        const tier = lowestTier(model.cost)
        if (tier === undefined) continue
        const capped = capLimits(model.limit, tier)
        if (!capped) continue
        model.limit.input = capped.input
      }
    }).pipe(Effect.orDie)

    const registration = yield* ctx.rpc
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

    const active = new Map<string, { model: string; threshold: number }>()
    yield* ctx.event
      .subscribe({
        types: [
          "session.compaction.started",
          "session.compaction.ended",
          "session.compaction.failed",
          "session.deleted",
        ],
      })
      .pipe(
        Stream.runForEach((event) =>
          Effect.gen(function* () {
            const sessionID = event.data.sessionID
            if (event.type === "session.deleted") {
              active.delete(sessionID)
              return
            }
            if (event.type !== "session.compaction.started") {
              const seen = active.get(sessionID)
              if (!seen) return
              active.delete(sessionID)
              yield* registration.events
                .emit("compaction", {
                  sessionID,
                  ...seen,
                  outcome: event.type === "session.compaction.failed" ? "failed" : "ended",
                })
                .pipe(Effect.catchCause(warning("failed to publish a Tier Guard compaction event")))
              return
            }
            if (!settings.enabled) return
            const session = yield* ctx.session
              .get({ sessionID: Session.ID.make(sessionID) })
              .pipe(Effect.option)
            if (Option.isNone(session) || !session.value.model) return
            const modelRef = session.value.model
            const listed = yield* ctx.model.list().pipe(Effect.option)
            if (Option.isNone(listed)) return
            const model = listed.value.data.find(
              (entry) => entry.providerID === modelRef.providerID && entry.modelID === modelRef.id,
            )
            if (!model) return
            const threshold = lowestTier(model.cost)
            if (threshold === undefined) return
            // The API model list can be the source list, not the transformed
            // one. Accept either the rule's cap or an input already at it.
            if (!capLimits(model.limit, threshold) && model.limit.input !== threshold) return
            const label = `${model.providerID}/${model.modelID}`
            active.set(sessionID, { model: label, threshold })
            yield* registration.events
              .emit("compaction", { sessionID, model: label, threshold, outcome: "started" })
              .pipe(Effect.catchCause(warning("failed to publish a Tier Guard compaction event")))
          }).pipe(Effect.catchCause(warning("Tier Guard compaction event failed"))),
        ),
        Effect.forkScoped({ startImmediately: true }),
      )

    yield* Effect.logInfo("Tier Guard loaded", { enabled: settings.enabled })
  }),
})

export default Plugin
