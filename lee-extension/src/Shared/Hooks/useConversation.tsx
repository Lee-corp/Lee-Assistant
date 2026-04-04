import { type MutateOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import useMessage from "./useMessage";
import type { ChatMessage, Opportunity } from "~Shared/Types";
import { getMessages } from "~Shared/Api";
import { useRouting } from "~Shared/Context/RoutingContext";

function getKey(persona: string|undefined) {
  return ['create-conversation', persona]
}

interface ConversationOptions {
  postProcessing?: boolean
  opportunity?: Opportunity
}
export function useConversation(options: ConversationOptions = {postProcessing: true}) {
  const {state: routingState} = useRouting<{opportunity: Opportunity}>()
  const queryClient = useQueryClient()
  const opportunity : Opportunity|undefined  = options.opportunity || routingState?.opportunity;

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
        queryClient.setQueryData(['messages', state.conversationId], (messages: ChatMessage[]) => [
          ...messages,
          // TODO: make usre the id of the message is the same as the one in the backend to avoid rerendering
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

  return {
    messageHistory: messageHistoryQuery,
    currentConversation: currentConversationQuery,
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
