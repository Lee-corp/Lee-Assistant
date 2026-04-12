import { type MutateOptions, useMutation, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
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

  const messageHistoryQuery = useInfiniteQuery({
    queryKey: ["messages", opportunity.id],
    queryFn: async ({ pageParam = 0 }) => {
      const messages = await getMessages(opportunity.id, pageParam as number, 20);
      return messages;
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < 20) return undefined;
      return allPages.length * 20;
    },
  });

  const flatMessages = messageHistoryQuery.data?.pages?.slice().reverse().flat() || [];

  const addMessageToCache = (newMessage: ChatMessage) => {
    queryClient.setQueryData(["messages", opportunity.id], (data: any) => {

      if (!data || !data.pages || data.pages.length === 0) {
        return {
          pages: [[newMessage]],
          pageParams: [0]
        };
      }
      const newPages = [...data.pages];

      newPages[0] = [...newPages[0], newMessage];
      return { ...data, pages: newPages };
    });
  };

  const messageMutation = useMutation({
    mutationFn: async (vars: { input: string }) => {
      const { input } = vars;
      const id = opportunity.id;
      if (!input.trim() || !id || !currentConversationQuery.isSuccess) return;

      const messageText = input.trim();

      addMessageToCache({
        role: "user",
        id: "user-" + Date.now(),
        content: messageText,
      } as ChatMessage);

      const response = await sendMessageApi(id, messageText);

      addMessageToCache({
        role: "assistant",
        id: "assist-" + Date.now(),
        content: response.content,
      } as ChatMessage);
    },
    onError: async (error: Error) => {
      const errorMessage =
        error.message ||
        "Failed to process your request. Please try a different question.";

      addMessageToCache({
        id: "error-" + Date.now(),
        role: "error",
        content: errorMessage,
        error: true,
      } as ChatMessage);
    },
  });

  const sendMessage = async function (
    input: string,
    options?: MutateOptions<void, Error, { input: string }, unknown>,
  ) {
    await messageMutation.mutateAsync({ input }, options);
  };

  return {
    messageHistory: {
      ...messageHistoryQuery,
      data: flatMessages,
    },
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
