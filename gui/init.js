const plugin = require("@opencode/plugin")
const lib = require("./lib")

module.exports = plugin.defineWindow((ctx) => {
  const Server = ctx.GetService("Server")
  const Toast = ctx.GetService("Toast")
  const I18n = ctx.GetService("I18n")

  const rpc = async (method, input) => {
    const res = await Server.RpcAsync(lib.RPC_ID, method, input)
    if (!res.ok) {
      const body = res.json
      const message =
        body && typeof body === "object" && typeof body.message === "string"
          ? body.message
          : res.error || res.text || `Tier Guard RPC failed (${res.status}).`
      throw new Error(message)
    }
    const body = res.json
    return body && typeof body === "object" && "output" in body ? body.output : body
  }

  const run = async () => {
    try {
      const result = lib.parseToggleResult(await rpc("toggle", {}))
      Toast.Show({
        title: I18n.T("title"),
        description: result ? result.message : "Tier Guard changed.",
        variant: result && result.enabled ? "success" : "default",
        duration: 8,
      })
    } catch (error) {
      Toast.Show({
        title: I18n.T("title"),
        description: error instanceof Error ? error.message : "Tier Guard command failed.",
        variant: "error",
        duration: 10,
      })
    }
  }

  Server.OnEvent(`rpc.${lib.RPC_ID}.`).Connect((event) => {
    if (event.type !== lib.COMPACTION_EVENT) return
    const data = lib.parseCompaction(event.data)
    if (!data) return
    const variant = lib.compactionVariant(data)
    Toast.Show({
      title: I18n.T("title"),
      description: lib.compactionMessage(data),
      variant: variant === "info" ? "default" : variant,
      duration: data.outcome === "started" ? 10 : 5,
    })
  })

  ctx.AddCommand({
    id: "toggle",
    title: I18n.T("title"),
    description: I18n.T("description"),
    run,
  })
})
