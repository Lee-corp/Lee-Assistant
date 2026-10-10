import { type MutateOptions, useMutation, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useCallback, useMemo } from "react";
import type { ChatMessage, Opportunity } from "~Shared/Types";
import { getMessages, sendMessage as sendMessageApi } from "~Shared/Api";
import { getConversationAttachments, sendMessageWithAttachments } from "~Shared/Api/chat.attachments.api";
import { CHAT_ATTACHMENTS_ENABLED } from "~Shared/Attachments/config";
import type { PendingAttachment } from "~Shared/Attachments/types";
import type { ConfirmationRequest, CreateOppResponse } from "~Shared/Api/chat.api";
import { useRouting } from "~Shared/Context/RoutingContext";
import { useIntegrations } from "./useIntegrations";

interface ConversationV2Options {
  postProcessing?: boolean;
  opportunity?: Opportunity;
  onResolved?: (response: any, decisions: Record<string, boolean>) => void;
}

export function useConversationV2(options: ConversationV2Options = {}) {
  const { state: routingState } = useRouting<{ opportunity: Opportunity }>();
  const queryClient = useQueryClient();
  const { isIntegrationActive } = useIntegrations();
  const opportunity: Opportunity | undefined = options.opportunity || routingState?.opportunity;

  if (!opportunity) {
    throw "Creating a conversation without having an opportunity state or opportunity in options is not allowed.";
  }

  const [mode, setMode] = useState<'discuss' | 'todo'>('discuss');
  const toggleMode = useCallback(() => {
    setMode(prev => prev === 'discuss' ? 'todo' : 'discuss');
  }, []);

  // Track a pending confirmation for deferred tool approval
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    confirmation: ConfirmationRequest;
    conversationId: string;
    messageId: string;
  } | null>(null);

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

  // ── Chat attachments (feature-flagged, default off) ─────────────────────
  // Persisted attachment rows for this conversation, joined client-side with
  // the message history for rendering chips on user messages.
  const conversationAttachmentsQuery = useQuery({
    queryKey: ["conversation-attachments", opportunity.id],
    queryFn: () => getConversationAttachments(opportunity.id),
    enabled: CHAT_ATTACHMENTS_ENABLED && isIntegrationActive('attachments'),
  });

  const attachmentsByMessageId = useMemo(() => {
    const map: Record<string, { name: string }[]> = {};
    for (const att of conversationAttachmentsQuery.data ?? []) {
      if (!map[att.message_id]) map[att.message_id] = [];
      map[att.message_id].push({ name: att.filename });
    }
    return map;
  }, [conversationAttachmentsQuery.data]);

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

  const updateMessageInCache = (messageId: string, updates: Partial<ChatMessage>) => {
    queryClient.setQueryData(["messages", opportunity.id], (data: any) => {
      if (!data?.pages) return data;
      const newPages = data.pages.map((page: ChatMessage[]) =>
        page.map((msg) => msg.id === messageId ? { ...msg, ...updates } : msg)
      );
      return { ...data, pages: newPages };
    });
  };

  const messageMutation = useMutation({
    mutationFn: async (vars: { input: string; attachments?: PendingAttachment[] }) => {
      const { input, attachments } = vars;
      const id = opportunity.id;
      const hasAttachments = Boolean(attachments && attachments.length > 0);
      if ((!input.trim() && !hasAttachments) || !id || !currentConversationQuery.isSuccess) return;

      const messageText = input.trim();

      addMessageToCache({
        role: "user",
        id: "user-" + Date.now(),
        content: messageText,
        attachments: attachments?.map((att) => ({ name: att.name, size: att.size, type: att.type })),
      } as ChatMessage);

      // Attachments ride along a dedicated multipart endpoint (chat.attachments.api);
      // the plain-text path is completely untouched.
      const response: CreateOppResponse = hasAttachments
        ? await sendMessageWithAttachments(id, messageText, mode, attachments!.map((att) => att.file))
        : await sendMessageApi(id, messageText, mode);

      if (hasAttachments) {
        // Re-sync persisted attachment rows for history rendering
        queryClient.invalidateQueries({ queryKey: ["conversation-attachments", id] });
      }

      if (response.type === 'confirmation') {
        // Add a confirmation message to the chat
        const confirmMsgId = "confirm-" + Date.now();
        addMessageToCache({
          role: "assistant",
          id: confirmMsgId,
          content: "",
          type: "confirmation",
          confirmation: response.confirmation,
        } as any);

        setPendingConfirmation({
          confirmation: response.confirmation,
          conversationId: response.conversation_id,
          messageId: confirmMsgId,
        });
      } else {
        addMessageToCache({
          role: "assistant",
          id: "assist-" + Date.now(),
          content: response.content,
        } as ChatMessage);
      }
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
      } as unknown as ChatMessage);
    },
  });

  // Resolve a pending confirmation (approve/reject deferred tool requests)
  const resolveConfirmationMutation = useMutation({
    mutationFn: async (decisions: Record<string, boolean>) => {
      let targetMessageId = pendingConfirmation?.messageId;

      if (!targetMessageId) {
        const data = queryClient.getQueryData(["messages", opportunity.id]) as any;
        if (data?.pages) {
          for (const page of data.pages) {
            for (const msg of page) {
              if (msg.type === 'confirmation' || msg.content?.startsWith('[confirmation_requested:')) {
                if (msg.resolved === undefined) {
                  targetMessageId = msg.id;
                  break;
                }
              }
            }
            if (targetMessageId) break;
          }
        }
      }

      if (targetMessageId) {
        // Mark the confirmation message as resolved
        updateMessageInCache(targetMessageId, {
          resolved: decisions,
        } as any);
      }

      // Call the dedicated resolve endpoint
      const { resolveConfirmation: resolveApi } = await import("~Shared/Api/chat.api");
      const response = await resolveApi(opportunity.id, decisions, mode);

      setPendingConfirmation(null);

      if (response.type === 'text') {
        addMessageToCache({
          role: "assistant",
          id: "assist-" + Date.now(),
          content: response.content,
        } as ChatMessage);
      } else if (response.type === 'confirmation') {
        // Another confirmation came back (rare but possible)
        const confirmMsgId = "confirm-" + Date.now();
        addMessageToCache({
          role: "assistant",
          id: confirmMsgId,
          content: "",
          type: "confirmation",
          confirmation: response.confirmation,
        } as any);
        setPendingConfirmation({
          confirmation: response.confirmation,
          conversationId: response.conversation_id,
          messageId: confirmMsgId,
        });
      }
    },
    onSuccess: (response, decisions) => {
      // Force a fresh fetch of messages to ensure the [confirmation_resolved] 
      // marker is visible and the state is correctly derived from DB.
      queryClient.invalidateQueries({ queryKey: ["messages", opportunity.id] });
      options.onResolved?.(response, decisions);
    },
    onError: (error: Error) => {
      // Revert the optimistic 'resolved' update so buttons re-enable
      if (pendingConfirmation) {
        updateMessageInCache(pendingConfirmation.messageId, {
          resolved: undefined,
        } as any);
      }
    },
  });

  const sendMessage = async function (
    input: string,
    extra?: { attachments?: PendingAttachment[] },
    options?: MutateOptions<void, Error, { input: string; attachments?: PendingAttachment[] }, unknown>,
  ) {
    await messageMutation.mutateAsync({ input, attachments: extra?.attachments }, options);
  };

  const ignoreConfirmation = () => {
    if (pendingConfirmation) {
      updateMessageInCache(pendingConfirmation.messageId, {
        resolved: 'ignored',
      } as any);
      setPendingConfirmation(null);
    } else {
      // Look for any unresolved confirmation in the cache and mark it ignored
      const data = queryClient.getQueryData(["messages", opportunity.id]) as any;
      if (data?.pages) {
        for (const page of data.pages) {
          for (const msg of page) {
            if ((msg.type === 'confirmation' || msg.content?.startsWith('[confirmation_requested:')) && msg.resolved === undefined) {
              updateMessageInCache(msg.id, {
                resolved: 'ignored',
              } as any);
              break;
            }
          }
        }
      }
    }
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
    pendingConfirmation,
    resolveConfirmation: resolveConfirmationMutation.mutate,
    isResolvingConfirmation: resolveConfirmationMutation.isPending,
    resolveConfirmationError: resolveConfirmationMutation.error?.message ?? null,
    ignoreConfirmation,
    mode,
    setMode,
    toggleMode,
    attachmentsByMessageId,
  };
}

