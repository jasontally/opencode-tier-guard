/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui"
import { compactionMessage, compactionVariant } from "./copy.js"
import { PLUGIN_ID } from "./id.js"
import { parseCompaction, parseToggleResult, TierGuardRpc } from "./rpc.js"

export default Plugin.define({
  id: PLUGIN_ID,
  setup(context) {
    const client = context.client.rpc(TierGuardRpc)
    const unsubscribe = client.events.on("compaction", (event) => {
      const data = parseCompaction(event.data)
      if (!data) return
      context.ui.toast.show({
        title: "Tier Guard",
        message: compactionMessage(data),
        variant: compactionVariant(data),
        duration: data.outcome === "started" ? 10_000 : 5_000,
        sessionID: data.sessionID,
      })
    })

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: `${PLUGIN_ID}.command`,
          title: "Tier Guard",
          description: "Compact before a higher context-price tier",
          palette: true,
          run: async () => {
            try {
              const result = parseToggleResult(await client.toggle({}))
              context.ui.toast.show({
                title: "Tier Guard",
                message: result?.message ?? "Tier Guard changed.",
                variant: result?.enabled ? "success" : "info",
                duration: 8_000,
              })
            } catch (error) {
              context.ui.toast.show({
                title: "Tier Guard",
                message: error instanceof Error ? error.message : "Tier Guard command failed.",
                variant: "error",
                duration: 10_000,
              })
            }
          },
        },
      ],
    }))

    return () => unsubscribe()
  },
})
