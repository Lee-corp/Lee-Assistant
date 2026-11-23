import React, { useEffect, useRef, useState } from 'react';
import { useRouting } from '~Shared/Context/RoutingContext';
import { useConversationV2, useIntegrations } from '~Shared/Hooks';
import type { Opportunity } from '~Shared/Types';
import { useToast } from '~Shared/Context/ToastContext';
import { useQueryClient } from '@tanstack/react-query';
import type { PendingAttachment } from '~Shared/Attachments/types';
import {
  ATTACHMENT_MAX_FILES,
  ATTACHMENT_MAX_FILE_SIZE_MB,
} from '~Shared/Attachments/config';

import { OpportunityChatHeader } from './ChatScreen/OpportunityChatHeader';
import { MessagesList } from './ChatScreen/MessagesList';
import { ChatInput, type ChatInputHandle } from './ChatScreen/ChatInput';

const isFileDrag = (dataTransfer: DataTransfer | null): boolean => {
  if (!dataTransfer) return false;
  return Array.from(dataTransfer.types || []).includes('Files');
};

export const ChatScreen = ({
  isWidget = false,
  widgetOpportunity,
  onCloseWidget,
  onToggleDetails
}: {
  isWidget?: boolean,
  widgetOpportunity?: Opportunity,
  onCloseWidget?: () => void,
  onToggleDetails?: () => void
}) => {
  const { navigate, goBack, state } = useRouting<{ opportunity: Opportunity }>();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isIntegrationActive } = useIntegrations();

  const opportunity: Opportunity | undefined = isWidget ? widgetOpportunity : state?.opportunity;
  if (!opportunity) {
    throw "Creating a conversation without having an opportunity state is not allowed."
  }

  const handleConfirmationResolve = (response: any, decisions: Record<string, boolean>) => {
    const isApproved = Object.values(decisions).some(v => v);
    if (isApproved) {
      toast({ message: "Action executed successfully", type: "success" });
    } else {
      toast({ message: "Action dismissed", type: "info" });
    }
    queryClient.invalidateQueries({ queryKey: ["reminders"] });
  };

  const {
    newMessage,
    currentConversation,
    messageHistory,
    resolveConfirmation,
    isResolvingConfirmation,
    resolveConfirmationError,
    ignoreConfirmation,
    mode,
    toggleMode,
    attachmentsByMessageId,
  } = useConversationV2({ opportunity, onResolved: handleConfirmationResolve })

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      toggleMode();
    }
  };

  const handleStartConversation = async () => {
    const welcomeMessage = `✋`;
    await newMessage.send(welcomeMessage);
  };

  const handleOpenOpportunityDetails = () => {
    if (isWidget && onToggleDetails) {
      onToggleDetails()
    } else {
      navigate('/opportunity-details', { state: { opportunity } })
    }
  };

  const handleSendMessage = async (messageToSend: string, attachments?: PendingAttachment[]) => {
    if (isResolvingConfirmation) {
      ignoreConfirmation();
    }
    await newMessage.send(messageToSend, { attachments });
  };

  const hasMessages = Boolean(messageHistory.data && messageHistory.data.length > 0);
  const isLoadingConfig = messageHistory.isPending || currentConversation.isPending;
  const isInputDisabled = newMessage.isLoading || currentConversation.isPending || isResolvingConfirmation;
  const allowAttachments = isIntegrationActive('attachments');
  const canDropAttachments = allowAttachments && (hasMessages || newMessage.isLoading) && !isInputDisabled;

  const chatInputRef = useRef<ChatInputHandle>(null);
  const dragCounterRef = useRef(0);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  useEffect(() => {
    if (!canDropAttachments) {
      dragCounterRef.current = 0;
      setIsDraggingFiles(false);
    }
  }, [canDropAttachments]);

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!canDropAttachments || !isFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    setIsDraggingFiles(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!canDropAttachments || !isFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!canDropAttachments) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDraggingFiles(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (!canDropAttachments) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDraggingFiles(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      chatInputRef.current?.addFiles(e.dataTransfer.files);
    }
  };

  if (isLoadingConfig) {
    return (
      <div className={`flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 ${mode === 'todo' ? 'mode-todo' : ''}`}>
        <OpportunityChatHeader
          opportunity={opportunity}
          isWidget={isWidget}
          onCloseWidget={onCloseWidget}
          onNavigateBack={goBack}
          onOpenDetails={handleOpenOpportunityDetails}
        />
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center animate-in fade-in slide-in-from-bottom-2">
            <div className={`w-12 h-12 border-4 rounded-full animate-spin mb-4 shadow-sm ${mode === 'todo' ? 'border-orange-300 border-t-orange-500' : 'border-brand-indigo/30 border-t-brand-indigo'}`} />
            <p className={`font-bold uppercase tracking-wider text-xs ${mode === 'todo' ? 'text-orange-600' : 'text-brand-indigo'}`}>Loading conversation...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      tabIndex={-1}
      className={`relative flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100 font-sans outline-none ${mode === 'todo' ? 'mode-todo' : ''}`}
      onKeyDown={handleKeyDown}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {isDraggingFiles && canDropAttachments && (
        <div
          className={`absolute inset-2 z-50 rounded-2xl border-2 border-dashed flex items-center justify-center pointer-events-none backdrop-blur-[2px] animate-in fade-in duration-150 ${
            mode === 'todo'
              ? 'border-orange-400 bg-orange-50/85'
              : 'border-brand-indigo bg-brand-indigo/10'
          }`}
        >
          <div className="bg-white/95 rounded-xl px-6 py-5 shadow-lg border border-gray-200 flex flex-col items-center text-center max-w-xs">
            <div
              className={`w-11 h-11 rounded-full flex items-center justify-center mb-3 ${
                mode === 'todo' ? 'bg-orange-100 text-orange-600' : 'bg-brand-indigo/10 text-brand-indigo'
              }`}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
            </div>
            <p className="text-sm font-semibold text-gray-800">Drop files to attach</p>
            <p className="text-xs text-gray-500 mt-1">
              Up to {ATTACHMENT_MAX_FILES} files ({ATTACHMENT_MAX_FILE_SIZE_MB}MB max) • PDF, Word, PowerPoint, Excel &amp; text
            </p>
          </div>
        </div>
      )}

      <OpportunityChatHeader
        opportunity={opportunity}
        isWidget={isWidget}
        onCloseWidget={onCloseWidget}
        onNavigateBack={goBack}
        onOpenDetails={handleOpenOpportunityDetails}
        hasMessages={hasMessages}
      />

      <MessagesList
        messageHistory={messageHistory}
        newMessage={newMessage}
        hasMessages={hasMessages}
        onStartConversation={handleStartConversation}
        opportunityName={opportunity.name}
        onResolveConfirmation={resolveConfirmation}
        isResolvingConfirmation={isResolvingConfirmation}
        resolveConfirmationError={resolveConfirmationError}
        attachmentsByMessageId={attachmentsByMessageId}
      />

      {
        (hasMessages || newMessage.isLoading) && (
          <>
            <ChatInput
              ref={chatInputRef}
              onSendMessage={handleSendMessage}
              onSwitchMode={toggleMode}
              mode={mode}
              disabled={isInputDisabled}
              allowAttachments={allowAttachments}
              allowModeSwitch
            />
          </>
        )
      }
    </div>
  );
};

export default ChatScreen;

