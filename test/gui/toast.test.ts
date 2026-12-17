import { describe, expect, test } from "bun:test"
import { compaction } from "../fixtures/compaction.js"
import { loadGui, loadLocale } from "./load.js"

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
const en = loadLocale("en.json")
const RPC_ID = "jasontally.model.tier-guard"

interface Toast {
  title: string
  description?: string
  variant?: string
  duration?: number
}

type EventHandler = (event: { type: string; data: unknown }) => void

function makeContext() {
  const toasts: Toast[] = []
  const commands: Array<Record<string, any>> = []
  const rpcCalls: Array<{ rpcId: string; method: string; input: unknown; options?: unknown }> = []
  const handlers: EventHandler[] = []
  const prefixes: string[] = []
  let toggleResult: unknown = { enabled: true, message: "Tier Guard enabled." }
  let toggleError: Error | undefined

  const services: Record<string, unknown> = {
    Server: {
      RpcAsync: async (rpcId: string, method: string, input: unknown, options?: unknown) => {
        rpcCalls.push({ rpcId, method, input, ...(options === undefined ? {} : { options }) })
        if (toggleError) {
          return { ok: false, status: 400, json: { _tag: "RpcError", message: toggleError.message }, error: toggleError.message }
        }
        return { ok: true, status: 200, json: { output: toggleResult } }
      },
      OnEvent: (prefix: string) => {
        prefixes.push(prefix)
        return {
          Connect: (handler: EventHandler) => {
            handlers.push(handler)
            return { Connected: true, Disconnect() {} }
          },
        }
      },
    },
    Sessions: { Routed: () => ({ id: "ses_test", directory: "/project" }) },
    Composer: { Directory: () => "/project" },
    Toast: { Show: (toast: Toast) => toasts.push(toast) },
    I18n: {
      T: (key: string) => en[key] ?? key,
      Number: (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ","),
    },
  }

  const context = {
    GetService: (name: string) => services[name],
    AddCommand: (spec: Record<string, any>) => {
      commands.push(spec)
      return { Withdraw() {}, Refresh() {} }
    },
  }

  return {
    context,
    toasts,
    commands,
    rpcCalls,
    prefixes,
    setToggleResult: (next: unknown) => {
      toggleResult = next
    },
    setToggleError: (next: Error | undefined) => {
      toggleError = next
    },
    emit: (type: string, data: unknown) => handlers.forEach((handler) => handler({ type, data })),
  }
}

function setup() {
  const fake = makeContext()
  const half = loadGui({ defineWindow: (setupFn) => ({ setup: setupFn }) }) as { setup: (ctx: unknown) => void }
  half.setup(fake.context)
  return fake
}

const COMPACTION = `rpc.${RPC_ID}.compaction`

describe("Tier Guard desktop GUI", () => {
  test("maps each compaction outcome to the desktop toast variant", async () => {
    const fake = setup()
    expect(fake.prefixes).toEqual([`rpc.${RPC_ID}.`])

    fake.emit(COMPACTION, { ...compaction, outcome: "started" })
    fake.emit(COMPACTION, { ...compaction, outcome: "ended" })
    fake.emit(COMPACTION, { ...compaction, outcome: "failed" })

    expect(fake.toasts.map((toast) => toast.variant)).toEqual(["default", "success", "error"])
    expect(fake.toasts.map((toast) => toast.description)).toEqual([
      "Compacting before the 100,000 token price tier.",
      "Early compaction finished.",
      "Early compaction failed.",
    ])
    expect(fake.toasts.map((toast) => toast.duration)).toEqual([10, 5, 5])
  })

  test("ignores other events and bad compaction data", async () => {
    const fake = setup()
    fake.emit(`rpc.${RPC_ID}.other`, compaction)
    fake.emit(COMPACTION, { sessionID: compaction.sessionID, outcome: "started" })
    expect(fake.toasts).toEqual([])
  })

  test("the command toggles and reports success", async () => {
    const fake = setup()
    fake.commands[0]!.run()
    await flush()
    expect(fake.rpcCalls).toEqual([
      { rpcId: RPC_ID, method: "toggle", input: {}, options: { directory: "/project" } },
    ])
    expect(fake.toasts.at(-1)).toEqual({
      title: "Tier Guard",
      description: "Tier Guard enabled.",
      variant: "success",
      duration: 8,
    })
  })

  test("disabling uses the default variant and failures use error", async () => {
    const fake = setup()
    fake.setToggleResult({ enabled: false, message: "Tier Guard disabled. Original context limits restored." })
    fake.commands[0]!.run()
    await flush()
    expect(fake.toasts.at(-1)).toEqual({
      title: "Tier Guard",
      description: "Tier Guard disabled. Original context limits restored.",
      variant: "default",
      duration: 8,
    })

    fake.setToggleError(new Error("rpc unavailable"))
    fake.commands[0]!.run()
    await flush()
    expect(fake.toasts.at(-1)).toEqual({
      title: "Tier Guard",
      description: "rpc unavailable",
      variant: "error",
      duration: 10,
    })
  })
})
