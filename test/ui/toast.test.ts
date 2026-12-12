import { describe, expect, test } from "bun:test"
import Plugin from "../../src/tui"
import { compactionMessage, compactionVariant } from "../../src/copy.js"
import { compaction } from "../fixtures/compaction.js"

type Toast = Record<string, unknown>

function makeContext() {
  const toasts: Toast[] = []
  const toggles: unknown[] = []
  let changed: ((event: { data: unknown }) => void) | undefined
  let commands: Array<{ run: () => Promise<void> }> = []
  let unsubscribed = false

  const rpc = {
    toggle: async (input: unknown) => {
      toggles.push(input)
      return { enabled: true, message: "Tier Guard enabled." }
    },
    events: {
      on: (_name: string, handler: (event: { data: unknown }) => void) => {
        changed = handler
        return () => {
          unsubscribed = true
        }
      },
    },
  }

  const context = {
    client: { rpc: () => rpc },
    ui: { toast: { show: (toast: Toast) => toasts.push(toast) } },
    keymap: {
      layer: (factory: () => { commands: Array<{ run: () => Promise<void> }> }) => {
        commands = factory().commands
      },
    },
  }

  return {
    context,
    toasts,
    toggles,
    commands: () => commands,
    emit: (data: unknown) => changed?.({ data }),
    unsubscribed: () => unsubscribed,
  }
}

describe("Tier Guard TUI", () => {
  test("shows the compaction toast for each outcome", () => {
    const fake = makeContext()
    const off = Plugin.setup(fake.context as never)

    for (const outcome of ["started", "ended", "failed"] as const) {
      fake.emit({ ...compaction, outcome })
    }

    expect(fake.toasts).toEqual([
      {
        title: "Tier Guard",
        message: compactionMessage({ ...compaction, outcome: "started" }),
        variant: compactionVariant({ ...compaction, outcome: "started" }),
        duration: 10_000,
        sessionID: compaction.sessionID,
      },
      {
        title: "Tier Guard",
        message: compactionMessage({ ...compaction, outcome: "ended" }),
        variant: compactionVariant({ ...compaction, outcome: "ended" }),
        duration: 5_000,
        sessionID: compaction.sessionID,
      },
      {
        title: "Tier Guard",
        message: compactionMessage({ ...compaction, outcome: "failed" }),
        variant: compactionVariant({ ...compaction, outcome: "failed" }),
        duration: 5_000,
        sessionID: compaction.sessionID,
      },
    ])
    expect(fake.toasts[2]?.variant).toBe("error")

    if (typeof off === "function") off()
  })

  test("the palette command toggles and reports success", async () => {
    const fake = makeContext()
    const off = Plugin.setup(fake.context as never)

    await fake.commands()[0]!.run()
    expect(fake.toggles).toEqual([{}])
    expect(fake.toasts.at(-1)).toEqual({
      title: "Tier Guard",
      message: "Tier Guard enabled.",
      variant: "success",
      duration: 8_000,
    })

    if (typeof off === "function") off()
    expect(fake.unsubscribed()).toBe(true)
  })

  test("ignores a malformed event", () => {
    const fake = makeContext()
    const off = Plugin.setup(fake.context as never)

    fake.emit({ sessionID: 1 })
    expect(fake.toasts).toHaveLength(0)

    if (typeof off === "function") off()
  })
})
