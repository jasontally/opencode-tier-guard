import { describe, expect, test } from "bun:test"
import Plugin from "../../src/gui"
import { compactionMessage } from "../../src/copy.js"
import { compaction } from "../fixtures/compaction.js"

type Toast = Record<string, unknown>

function makeContext() {
  const toasts: Toast[] = []
  const adds: Array<{ kind: unknown; factory: unknown }> = []
  let changed: ((event: { data: unknown }) => void) | undefined
  let unsubscribed = false
  let removed = 0

  const rpc = {
    toggle: async () => ({ enabled: true, message: "Tier Guard enabled." }),
    events: {
      on: (_name: string, handler: (event: { data: unknown }) => void) => {
        changed = handler
        return () => {
          unsubscribed = true
        }
      },
    },
  }

  const en = (Plugin as unknown as { i18n: { en: Record<string, string> } }).i18n.en

  const context = {
    client: { rpc: () => rpc },
    toast: { show: (toast: Toast) => toasts.push(toast) },
    t: (key: string) => en[key] ?? key,
    add: (kind: unknown, factory: unknown) => {
      adds.push({ kind, factory })
      return () => {
        removed += 1
      }
    },
  }

  return {
    context,
    toasts,
    adds,
    emit: (data: unknown) => changed?.({ data }),
    unsubscribed: () => unsubscribed,
    removed: () => removed,
  }
}

describe("Tier Guard desktop", () => {
  test("maps each compaction outcome to the desktop variant", () => {
    const fake = makeContext()
    const off = Plugin.setup!(fake.context as never)

    fake.emit({ ...compaction, outcome: "started" })
    fake.emit({ ...compaction, outcome: "ended" })
    fake.emit({ ...compaction, outcome: "failed" })

    expect(fake.toasts.map((toast) => toast.variant)).toEqual(["default", "success", "error"])
    expect(fake.toasts.map((toast) => toast.description)).toEqual([
      compactionMessage({ ...compaction, outcome: "started" }),
      compactionMessage({ ...compaction, outcome: "ended" }),
      compactionMessage({ ...compaction, outcome: "failed" }),
    ])
    expect(fake.toasts.map((toast) => toast.duration)).toEqual([10_000, 5_000, 5_000])

    if (typeof off === "function") off()
  })

  test("the desktop command toggles and reports success", async () => {
    const fake = makeContext()
    const off = Plugin.setup!(fake.context as never)

    const command = (fake.adds[0]?.factory as () => { run: () => void })()
    command.run()
    await Promise.resolve()
    await Promise.resolve()

    expect(fake.toasts.at(-1)).toMatchObject({
      title: "Tier Guard",
      description: "Tier Guard enabled.",
      variant: "success",
      duration: 8_000,
    })

    if (typeof off === "function") off()
    expect(fake.unsubscribed()).toBe(true)
    expect(fake.removed()).toBe(1)
  })
})
