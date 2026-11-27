import { Command, Plugin } from "@opencode/plugin/gui"
import { parseToggleResult, TierGuardRpc } from "./rpc.js"

export default Plugin.define({
  i18n: {
    en: {
      title: "Tier Guard",
      description: "Compact before a higher context-price tier",
    },
  },
  setup(ctx) {
    const client = () => ctx.client.rpc(TierGuardRpc)

    const run = async () => {
      try {
        const result = parseToggleResult(await client().toggle({}))
        ctx.toast.show({
          title: ctx.t("title"),
          description: result?.message ?? "Tier Guard changed.",
          variant: result?.enabled ? "success" : "default",
          duration: 8_000,
        })
      } catch (error) {
        ctx.toast.show({
          title: ctx.t("title"),
          description: error instanceof Error ? error.message : "Tier Guard command failed.",
          variant: "error",
          duration: 10_000,
        })
      }
    }

    const remove = ctx.add(
      Command,
      (): Command => ({
        id: "toggle",
        title: ctx.t("title"),
        description: ctx.t("description"),
        slash: { name: "tier" },
        run: () => {
          void run()
        },
      }),
    )

    return () => remove()
  },
})
