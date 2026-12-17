const plugin = require("@opencode/plugin")
const lib = require("./lib")

module.exports = plugin.defineWindow((ctx) => {
  const Server = ctx.GetService("Server")
  const Sessions = ctx.GetService("Sessions")
  const Composer = ctx.GetService("Composer")
  const Toast = ctx.GetService("Toast")
  const I18n = ctx.GetService("I18n")

  const currentDirectory = () => {
    const session = Sessions.Routed()
    if (session && typeof session.directory === "string" && session.directory !== "") return session.directory
    const directory = Composer.Directory()
    return typeof directory === "string" && directory !== "" ? directory : undefined
  }

  const rpc = async (method, input) => {
    const directory = currentDirectory()
    const res =
      directory === undefined
        ? await Server.RpcAsync(lib.RPC_ID, method, input)
        : await Server.RpcAsync(lib.RPC_ID, method, input, { directory })
    if (!res.ok) {
      const body = res.json
      const message =
        body && typeof body === "object" && typeof body.message === "string"
          ? body.message
          : res.error || res.text || `Tier Guard RPC failed (${res.status}).`
      throw { message }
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
        description: lib.errorMessage(error, "Tier Guard command failed."),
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
      description: lib.compactionMessage(data, (value) => I18n.Number(value)),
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
