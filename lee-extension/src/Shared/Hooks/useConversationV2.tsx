import { type MutateOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChatMessage, Opportunity } from "~Shared/Types";
import { getMessages, sendMessage as sendMessageApi } from "~Shared/Api";
import { useRouting } from "~Shared/Context/RoutingContext";

interface ConversationV2Options {
  postProcessing?: boolean;
  opportunity?: Opportunity;
}

export function useConversationV2(options: ConversationV2Options = {}) {
  const { state: routingState } = useRouting<{ opportunity: Opportunity }>();
  const queryClient = useQueryClient();
  const opportunity: Opportunity | undefined = options.opportunity || routingState?.opportunity;

  if (!opportunity) {
    throw "Creating a conversation without having an opportunity state or opportunity in options is not allowed.";
  }

  const currentConversationQuery = useQuery({
    queryKey: ["conversation", opportunity.id],
    queryFn: () => opportunity,
  });

  const messageHistoryOptions = () => ({
    queryKey: ["messages", opportunity.id],
    queryFn: async () => {
      const messages = await getMessages(opportunity.id);
      return messages;
    },
  });
  const messageHistoryQuery = useQuery(messageHistoryOptions());

  const messageMutation = useMutation({
    mutationFn: async (vars: { input: string }) => {
      const { input } = vars;
      const id = opportunity.id;
      if (!input.trim() || !id || !currentConversationQuery.isSuccess) return;

      const messageText = input.trim();
      const messages = await queryClient.ensureQueryData(messageHistoryOptions());

      queryClient.setQueryData(["messages", id], [
        ...messages,
        { role: "user", id: "user-" + Date.now(), content: messageText },
      ]);

      const response = await sendMessageApi(id, messageText);

      queryClient.setQueryData(["messages", id], (prev: ChatMessage[]) => [
        ...prev,
        {
          role: "assistant",
          id: "assist-" + Date.now(),
          content: response.content,
        },
      ]);
    },
    onError: async (error: Error) => {
      const errorMessage =
        error.message ||
        "Failed to process your request. Please try a different question.";

      const messages = await queryClient.ensureQueryData(messageHistoryOptions());
      queryClient.setQueryData(["messages", opportunity.id], [
        ...messages,
        {
          id: "error-" + Date.now(),
          role: "error",
          content: errorMessage,
          error: true,
        },
      ]);
    },
  });

  const sendMessage = async function (
    input: string,
    options?: MutateOptions<void, Error, { input: string }, unknown>,
  ) {
    await messageMutation.mutateAsync({ input }, options);
  };

  return {
    messageHistory: messageHistoryQuery,
    currentConversation: currentConversationQuery,
    newMessage: {
      ...messageMutation,
      send: sendMessage,
      state: messageMutation.isPending ? "loading" : messageMutation.isError ? "error" : messageMutation.isSuccess ? "success" : "idle",
      message: "",
      isLoading: messageMutation.isPending,
      isError: messageMutation.isError,
    },
  };
}
