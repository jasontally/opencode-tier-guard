import { Command, Plugin } from "@opencode/plugin/gui"
import { compactionMessage, compactionVariant } from "./copy.js"
import { parseCompaction, parseToggleResult, TierGuardRpc } from "./rpc.js"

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

    const unsubscribe = client().events.on("compaction", (event) => {
      const data = parseCompaction(event.data)
      if (!data) return
      const variant = compactionVariant(data)
      ctx.toast.show({
        title: ctx.t("title"),
        description: compactionMessage(data),
        variant: variant === "info" ? "default" : variant,
        duration: data.outcome === "started" ? 10_000 : 5_000,
      })
    })

    const remove = ctx.add(
      Command,
      (): Command => ({
        id: "toggle",
        title: ctx.t("title"),
        description: ctx.t("description"),
        run: () => {
          void run()
        },
      }),
    )

    return () => {
      unsubscribe()
      remove()
    }
  },
})
