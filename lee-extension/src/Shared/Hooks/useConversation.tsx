import { type MutateOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import useMessage from "./useMessage";
import type { ChatMessage, Opportunity } from "~Shared/Types";
import { getMessages } from "~Shared/Api";
import { dismissReminder, getReminders, createReminder } from "~Shared/Api/reminders.api";
import { useRouting } from "~Shared/Context/RoutingContext";
import { useToast } from "~Shared/Context";

function getKey(persona: string|undefined) {
  return ['create-conversation', persona]
}

export type PendingReminder = {
  title: string;
  description: string;
  date: string;
  opportunityId: string;
}

interface ConversationOptions {
  postProcessing?: boolean
}
export function useConversation(options: ConversationOptions = {postProcessing: true}) {
  const {state: routingState} = useRouting<{opportunity: Opportunity}>()
  const {toast} = useToast()
  const queryClient = useQueryClient()
  const [pendingReminder, setPendingReminder] = useState<PendingReminder | null>(null);
  const opportunity : Opportunity|undefined  = routingState?.opportunity;

  if (!opportunity) {
    throw "Creating a conversation without having an opportunity state is not allowed."
  }

  // TODO: check that the conversation has the same persona
  const currentConversationQuery = useQuery({
    queryKey: ['conversation', opportunity.id],
    queryFn: () => opportunity // personaChatService.getConversation(currentConversation!),
  });

  const messageHistoryOptions = () => ({
    queryKey: ['messages', opportunity.id],
    queryFn: async () => {
      // const messages = await personaChatService.getMessages(conversationId, 10);

      const messages = await getMessages(opportunity.id)
      return messages;
    },
  })
  const messageHistoryQuery = useQuery(messageHistoryOptions());

  const {sendMessage: sendMessageStream, message, state, reset} = useMessage({postProcessing: options.postProcessing})
  const messageMutation = useMutation({
    mutationFn: async (vars: {input: string}) => {
      const {input} = vars;
      const id = opportunity.id
      if (!input.trim() || !id || !currentConversationQuery.isSuccess) return;

      const messageText = input.trim()
      const messages = await queryClient.ensureQueryData(messageHistoryOptions())

      // TODO: send the same id with the user message, to achieve consistancy
      queryClient.setQueryData(['messages', id], [...messages, {role: 'user', id: 'user-' + Date.now(), content: messageText }])

      await sendMessageStream(id, messageText)
    },
    onError: async (error: Error) => {
      const errorMessage = error.message ||
        'Failed to process your request. Please try a different question.';

      
      const messages = await queryClient.ensureQueryData(
        messageHistoryOptions(),
      )
      // set fake error that needs to be removed when adding real data
      queryClient.setQueryData(['messages', opportunity.id], [...messages, {
        id: 'error-' + Date.now(),
        role: 'error',
        content: errorMessage,
        error: true
      }])
    }
  })

  useEffect(() => {
    if (state.state === 'success') {
      setTimeout(() => {
        // Parse for reminder and show toast
        const jsonMatch = message.match(/```json\s*(\{[\s\S]*?\})\s*```/);
        if (jsonMatch) {
          try {
            const parsedJson = JSON.parse(jsonMatch[1]);
            const parsed = parsedJson.reminder || parsedJson;
            if (parsed.title && parsed.date) {
              const prevReminders = queryClient.getQueryData<any[]>(['reminders']) || [];
              const isUpdate = prevReminders.some((r) => r.opportunityId === opportunity?.id && !r.isDismissed);
              
              if (parsed.action === 'create' && !isUpdate) {
                if (opportunity) {
                  setPendingReminder({
                    opportunityId: opportunity.id,
                    title: parsed.title,
                    description: parsed.description || '',
                    date: parsed.date
                  });
                }
              } else {
                const actionWord = isUpdate ? "updated" : "created";
                
                toast({
                  message: `Reminder ${actionWord}: ${parsed.title}`,
                  duration: 6000,
                  action: {
                    label: "Undo",
                    onClick: async () => {
                      if (opportunity) {
                        const reminders = await getReminders();
                        const oppReminders = reminders.filter(r => r.opportunityId === opportunity.id && !r.isDismissed);
                        oppReminders.sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
                        if (oppReminders.length > 0) {
                          await dismissReminder(oppReminders[0].id);
                          queryClient.invalidateQueries({ queryKey: ["reminders"] });
                        }
                      }
                    }
                  }
                });
                // Invalidate reminders since a new one was added remotely
                queryClient.invalidateQueries({ queryKey: ["reminders"] });
                
                // Tell the extension background worker to re-schedule its alarms instantly
                try {
                  if (chrome && chrome.runtime) {
                    chrome.runtime.sendMessage({ type: "SYNC_REMINDERS" });
                  }
                } catch (e) {
                  console.error("Failed to sync background reminder alarms:", e);
                }
              }
            }
          } catch (e) {
            console.error("Failed to parse reminder toast json", e);
          }
        }

        queryClient.setQueryData(['messages', state.conversationId], (messages: ChatMessage[]) => [
          ...messages,
          // TODO: make sure the id of the message is the same as the one in the backend to avoid rerendering
          {role: 'assistant', id: 'assist-' + Date.now(), content: message, /* visualization: state.postProcessedData?.visualization || [], */ buttons: state.postProcessedData?.buttons || []}
        ])
        reset()
      }, 100)
    }
    if (state.state === 'error') {
      queryClient.setQueryData(['messages', state.conversationId], (messages: ChatMessage[]) => [
        ...messages,
        {role: 'error', id: 'error-' + Date.now(), content: message}
      ])
      reset()
    }
  }, [state])

  const sendMessage = async function (input: string, options?: MutateOptions<void, Error, {input: string, conversationId?: string}, unknown>) {
    await messageMutation.mutateAsync({
      input,
    }, options)
  }

  const confirmPendingReminder = async (overriddenReminder?: PendingReminder) => {
    const finalReminder = overriddenReminder || pendingReminder;
    if (!finalReminder) return;
    // Always clear the popup first so the UI is unblocked immediately
    setPendingReminder(null);
    try {
      await createReminder(finalReminder);
      queryClient.invalidateQueries({ queryKey: ["reminders"] });
      try {
        if (chrome && chrome.runtime) {
          chrome.runtime.sendMessage({ type: "SYNC_REMINDERS" });
        }
      } catch (e) {
        // Chrome messaging may not be available in all contexts — safe to ignore
      }
    } catch (e) {
      console.error("Failed to confirm reminder creation:", e);
    }
  };

  const cancelPendingReminder = () => {
    setPendingReminder(null);
  };

  return {
    messageHistory: messageHistoryQuery,
    currentConversation: currentConversationQuery,
    pendingReminder,
    setPendingReminder,
    confirmPendingReminder,
    cancelPendingReminder,
    newMessage: {
      ...messageMutation,
      send: sendMessage,
      state: state.state,
      message,
      isLoading: state.state !== 'idle',
      isError: messageMutation.isError || state.state === 'error'
    }
  }
}

