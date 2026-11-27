import { Plugin } from "@opencode/plugin/tui"
import { PLUGIN_ID } from "./id.js"
import { parseToggleResult, TierGuardRpc } from "./rpc.js"

export default Plugin.define({
  id: PLUGIN_ID,
  setup(context) {
    const client = context.client.rpc(TierGuardRpc)

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: `${PLUGIN_ID}.command`,
          title: "Tier Guard",
          description: "Compact before a higher context-price tier",
          slash: { name: "tier" },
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
  },
})
