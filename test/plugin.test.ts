import { describe, expect, test } from "bun:test"
import { Effect, Exit, Queue, Schema, Stream } from "effect"
import { TestClock } from "effect/testing"
import { Plugin } from "../src/index.js"

type Json = Schema.Json

const SOURCE = [
  {
    providerID: "p",
    modelID: "m",
    limit: { context: 1_000_000, input: 900_000, output: 100_000 },
    cost: [
      { input: 1, output: 2 },
      { tier: { type: "context", size: 200_000 }, input: 2, output: 4 },
    ],
  },
  {
    providerID: "p",
    modelID: "small",
    limit: { context: 128_000, output: 10_000 },
    cost: [{ input: 1, output: 2 }],
  },
]

function makeHost(options: { failRpc?: boolean; enabled?: boolean; queue?: Queue.Queue<unknown> } = {}) {
  const store = new Map<string, Json>()
  if (options.enabled === false) store.set("settings", { enabled: false })
  let handlers: Record<string, (input: unknown) => Effect.Effect<unknown, unknown>> = {}
  const commands: Array<{ name: string; execute: (input: { sessionID: string }) => Effect.Effect<void, never, never> }> = []
  const notices: string[] = []
  const events: Array<{ name: string; data: unknown }> = []
  let transforms: Array<(editor: any) => void> = []
  let models = structuredClone(SOURCE) as Array<any>
  let reloads = 0

  const host = {
    app: { name: "test", version: "0.0.0", channel: "local" },
    options: {},
    storage: {
      get: (key: string) => Effect.sync(() => store.get(key)),
      set: (key: string, value: Json) => Effect.sync(() => void store.set(key, value)),
      remove: (key: string) => Effect.sync(() => void store.delete(key)),
    },
    model: {
      list: () => Effect.succeed({ data: models }),
      transform: (callback: (editor: any) => void) =>
        Effect.sync(() => {
          transforms.push(callback)
          return { dispose: Effect.void }
        }),
      reload: () =>
        Effect.sync(() => {
          reloads += 1
          models = structuredClone(SOURCE) as Array<any>
          const editor = { list: () => models }
          for (const transform of transforms) transform(editor)
        }),
    },
    session: {
      get: () => Effect.succeed({ model: { providerID: "p", id: "m" } }),
      synthetic: (input: { text: string }) =>
        Effect.sync(() => {
          notices.push(input.text)
        }),
    },
    command: {
      transform: (callback: (editor: { add: (command: (typeof commands)[number]) => void }) => void) =>
        Effect.sync(() => {
          callback({ add: (command) => commands.push(command) })
          return { dispose: Effect.void }
        }),
    },
    event: {
      subscribe: () => (options.queue ? Stream.fromQueue(options.queue as Queue.Queue<any>) : Stream.empty),
    },
    rpc: {
      register: (_definition: unknown, value: typeof handlers) =>
        options.failRpc
          ? Effect.fail(new Error("rpc registration failed"))
          : Effect.sync(() => {
              handlers = value
              return {
                events: {
                  emit: (name: string, data: unknown) =>
                    Effect.sync(() => {
                      events.push({ name, data })
                    }),
                },
                dispose: Effect.void,
              }
            }),
    },
  }

  return {
    host,
    store,
    handlers: () => handlers,
    models: () => models,
    reloads: () => reloads,
    commands,
    notices,
    events,
  }
}

const yieldUntil = (check: () => Effect.Effect<boolean>) =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (yield* check()) return
      yield* Effect.yieldNow
    }
    return yield* Effect.die(new Error("condition not reached"))
  })

describe("Tier Guard", () => {
  test("caps a model at its price tier and restores on disable", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const fake = makeHost()
          yield* Plugin.effect(fake.host as never)
          yield* fake.host.model.reload()

          expect(fake.models()[0].limit.context).toBe(1_000_000)
          expect(fake.models()[0].limit.input).toBe(200_000)
          expect(fake.models()[1].limit.context).toBe(128_000)

          const off = yield* (fake.handlers().toggle({}) as Effect.Effect<unknown, never, never>)
          expect(off).toMatchObject({ enabled: false })
          expect(fake.models()[0].limit.context).toBe(1_000_000)
          expect(fake.models()[0].limit.input).toBe(900_000)

          const on = yield* (fake.handlers().toggle({}) as Effect.Effect<unknown, never, never>)
          expect(on).toMatchObject({ enabled: true })
          expect(fake.models()[0].limit.input).toBe(200_000)
        }),
      ).pipe(Effect.provide(TestClock.layer())),
    )
  })

  test("starts from a persisted disabled setting", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const fake = makeHost({ enabled: false })
          yield* Plugin.effect(fake.host as never)
          yield* fake.host.model.reload()
          expect(fake.models()[0].limit.input).toBe(900_000)

          yield* (fake.handlers().toggle({}) as Effect.Effect<unknown, never, never>)
          expect(fake.models()[0].limit.input).toBe(200_000)
        }),
      ).pipe(Effect.provide(TestClock.layer())),
    )
  })

  test("the server command toggles Tier Guard and reports in the session", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const fake = makeHost()
          yield* Plugin.effect(fake.host as never)
          const command = fake.commands.find((entry) => entry.name === "tier")
          expect(command).toBeDefined()
          yield* command!.execute({ sessionID: "ses_test" })
          expect(fake.store.get("settings")).toEqual({ enabled: false })
          expect(fake.notices.at(-1)).toContain("Tier Guard disabled")
        }),
      ).pipe(Effect.provide(TestClock.layer())),
    )
  })

  test("setup fails cleanly when RPC registration fails", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const fake = makeHost({ failRpc: true })
          const exit = yield* Effect.exit(Plugin.effect(fake.host as never))
          expect(Exit.isFailure(exit)).toBe(true)
        }),
      ).pipe(Effect.provide(TestClock.layer())),
    )
  })

  test("emits compaction start, end, and failure for a capped model", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const queue = yield* Queue.unbounded<unknown>()
          const fake = makeHost({ queue })
          yield* Plugin.effect(fake.host as never)
          yield* fake.host.model.reload()

          yield* Queue.offer(queue, { type: "session.compaction.started", data: { sessionID: "ses_test" } })
          yield* yieldUntil(() =>
            Effect.sync(() => fake.events.some((event) => (event.data as { outcome?: string }).outcome === "started")),
          )

          yield* Queue.offer(queue, { type: "session.compaction.ended", data: { sessionID: "ses_test" } })
          yield* yieldUntil(() =>
            Effect.sync(() => fake.events.some((event) => (event.data as { outcome?: string }).outcome === "ended")),
          )

          yield* Queue.offer(queue, { type: "session.compaction.started", data: { sessionID: "ses_test" } })
          yield* yieldUntil(() =>
            Effect.sync(
              () =>
                fake.events.filter((event) => (event.data as { outcome?: string }).outcome === "started").length === 2,
            ),
          )
          yield* Queue.offer(queue, { type: "session.compaction.failed", data: { sessionID: "ses_test" } })
          yield* yieldUntil(() =>
            Effect.sync(() => fake.events.some((event) => (event.data as { outcome?: string }).outcome === "failed")),
          )
        }),
      ).pipe(Effect.provide(TestClock.layer())),
    )
  })

  test("labels a compaction when the source list has no input cap", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const queue = yield* Queue.unbounded<unknown>()
          const fake = makeHost({ queue })
          yield* Plugin.effect(fake.host as never)

          // The transform writes the cap into SOURCE. The API list returns the
          // source model, so remove it to match production.
          const model = SOURCE[0]!
          const saved = model.limit.input
          model.limit.input = undefined
          try {
            yield* Queue.offer(queue, { type: "session.compaction.started", data: { sessionID: "ses_test" } })
            yield* yieldUntil(() =>
              Effect.sync(() =>
                fake.events.some((event) => (event.data as { outcome?: string }).outcome === "started"),
              ),
            )
          } finally {
            model.limit.input = saved
          }
        }),
      ).pipe(Effect.provide(TestClock.layer())),
    )
  })

  test("persists the setting and starts enabled by default", async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const fake = makeHost()
          yield* Plugin.effect(fake.host as never)
          yield* fake.host.model.reload()
          expect(fake.models()[0].limit.input).toBe(200_000)

          yield* (fake.handlers().toggle({}) as Effect.Effect<unknown, never, never>)
          expect(fake.store.get("settings")).toEqual({ enabled: false })
        }),
      ).pipe(Effect.provide(TestClock.layer())),
    )
  })
})
