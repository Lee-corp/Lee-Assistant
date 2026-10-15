import { useQuery } from "@tanstack/react-query"
import React from "react"

import { getMcpConnectionInfo } from "~Shared/Api"
import { Icons, Tag } from "~Shared/UI"

interface McpAccessCardProps {
  /** Whether the "mcp" integration is active for the current user. */
  isActive: boolean
}

const CLIENT_STEPS = [
  {
    name: "Claude",
    detail:
      "Settings → Connectors → Add custom connector, then paste the server URL."
  },
  {
    name: "ChatGPT",
    detail:
      "Settings → Connectors → Advanced → Developer mode, then add the server URL."
  },
  {
    name: "Cursor / Claude Desktop",
    detail: "Add the URL as a remote MCP server in your MCP config."
  }
]

/**
 * Surfaces the remote MCP server endpoint so users can connect external AI
 * tools (Claude, ChatGPT, …) to their opportunity context.
 *
 * Authentication is handled by the MCP OAuth flow, so there is no secret to
 * copy — only the server URL.
 */
export const McpAccessCard = ({ isActive }: McpAccessCardProps) => {
  const [copied, setCopied] = React.useState(false)

  const { data, isLoading, isError } = useQuery({
    queryKey: ["mcp-connection-info"],
    queryFn: getMcpConnectionInfo,
    enabled: isActive
  })

  const serverUrl = data?.serverUrl ?? null

  const handleCopy = async () => {
    if (!serverUrl) return
    try {
      await navigator.clipboard.writeText(serverUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard may be unavailable; the URL is still selectable below.
    }
  }

  if (!isActive) {
    return null
  }

  return (
    <div className="mt-4 p-4 rounded-2xl border border-brand-indigo/15 bg-brand-indigo/5">
      <div className="flex items-center gap-2 mb-1">
        <Icons.Sparkles className="w-4 h-4 text-brand-indigo" />
        <h3 className="text-sm font-bold text-slate-800">
          Use your opportunity context in Claude or ChatGPT
        </h3>
      </div>
      <p className="text-xs text-brand-gray font-medium leading-relaxed">
        Connect an external AI tool to Lee through MCP to use its generation
        tools (slides, documents, summaries) on your opportunities. You sign in
        with your Lee account when you connect.
      </p>

      {isLoading && (
        <p className="text-xs text-brand-gray animate-pulse font-medium mt-3">
          Loading connection details…
        </p>
      )}

      {isError && (
        <p className="text-xs text-brand-rose font-medium mt-3">
          Could not load the MCP connection details. Please try again later.
        </p>
      )}

      {!isLoading && !isError && (
        <>
          {data?.enabled && serverUrl ? (
            <>
              <div className="flex items-center gap-2 mt-3">
                <code className="flex-1 min-w-0 truncate text-xs bg-white/70 border border-gray-200/60 rounded-lg px-3 py-2 text-slate-700">
                  {serverUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="text-xs font-bold text-brand-indigo px-3 py-2 rounded-lg hover:bg-brand-indigo/10 transition-colors">
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>

              <div className="mt-3 space-y-2">
                {CLIENT_STEPS.map((step) => (
                  <div key={step.name} className="flex gap-2">
                    <Tag variant="secondary">{step.name}</Tag>
                    <span className="text-xs text-brand-gray font-medium leading-relaxed">
                      {step.detail}
                    </span>
                  </div>
                ))}
              </div>

              {data.tools.length > 0 && (
                <p className="text-[10px] text-brand-gray/70 font-medium mt-3">
                  Available tools: {data.tools.join(", ")}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-brand-gray font-medium mt-3">
              The MCP server is not available right now. Please contact your
              administrator.
            </p>
          )}
        </>
      )}
    </div>
  )
}
