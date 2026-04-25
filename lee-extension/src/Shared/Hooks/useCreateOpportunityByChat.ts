import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"

import { sendCreateOppMessage } from "~Shared/Api"
import { useRouting } from "~Shared/Context/RoutingContext"

import { useChatEngine, type ChatEntry } from "./useChatEngine"

const WELCOME_ENTRY: ChatEntry = {
  kind: "assistant",
  id: "welcome",
  content:
    "Describe the opportunity you want to create. Include as many details as you can - name, client, stage, expected close date, deal value, etc.",
}

interface UseCreateOpportunityByChatProps {
  isWidget?: boolean
  onCloseWidget?: () => void
}

export const useCreateOpportunityByChat = ({
  isWidget = false,
  onCloseWidget,
}: UseCreateOpportunityByChatProps = {}) => {
  const { navigate } = useRouting()
  const queryClient = useQueryClient()

  const {
    entries,
    isSending,
    resolvingId,
    pendingConfirmation,
    sendMessage,
    resolveConfirmation,
  } = useChatEngine({
    transport: (payload) => sendCreateOppMessage("request", payload),
    initialEntries: [WELCOME_ENTRY],
  })

  const [conversationActive, setConversationActive] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [entries, isSending, resolvingId])

  const handleSend = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    setConversationActive(true)
    await sendMessage(trimmed)
  }

  const handleResolve = (
    entryId: string,
    decisions: Record<string, boolean>,
  ) => resolveConfirmation(entryId, decisions)

  const handleExit = () => {
    if (isWidget && onCloseWidget) {
      onCloseWidget()
    } else {
      navigate("/opportunities")
    }
  }

  const handleFinish = async () => {
    if (conversationActive) {
      try {
        await sendCreateOppMessage("finish")
      } catch (err) {
        console.warn("Failed to finish create-opportunity conversation", err)
      }
      setConversationActive(false)
      await queryClient.invalidateQueries({ queryKey: ["opportunities"] })
    }
    handleExit()
  }

  const isLoading = isSending || resolvingId !== null

  return {
    entries,
    isLoading,
    resolvingId,
    conversationActive,
    messagesEndRef,
    handleSend,
    handleResolve,
    handleFinish,
    handleExit,
    hasPendingConfirmation: pendingConfirmation !== null,
  }
}
