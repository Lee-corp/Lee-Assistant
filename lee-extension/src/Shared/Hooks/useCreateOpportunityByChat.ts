import { useState, useRef, useEffect } from 'react';
import { useRouting } from '~Shared/Context/RoutingContext';
import { sendCreateOppMessage } from '~Shared/Api';
import type { ConfirmationOption } from '~Shared/Api/chat.api';
import { useQueryClient } from '@tanstack/react-query';

export interface ChatEntry {
  id: string;
  type: 'user' | 'assistant' | 'error' | 'confirmation';
  content: string;
  confirmation?: {
    options: ConfirmationOption[];
    resolved?: Record<string, boolean>;
  };
}

let entryCounter = 0;
const nextId = () => `entry-${++entryCounter}`;

interface UseCreateOpportunityByChatProps {
  isWidget?: boolean;
  onCloseWidget?: () => void;
}

export const useCreateOpportunityByChat = ({ 
  isWidget = false, 
  onCloseWidget 
}: UseCreateOpportunityByChatProps = {}) => {
  const { navigate } = useRouting();
  const queryClient = useQueryClient();

  const [entries, setEntries] = useState<ChatEntry[]>([
    { id: nextId(), type: 'assistant', content: 'Describe the opportunity you want to create. Include as many details as you can - name, client, stage, expected close date, deal value, etc.' },
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [conversationActive, setConversationActive] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [entries, isLoading]);

  const addEntry = (entry: Omit<ChatEntry, 'id'>) => {
    const newEntry = { ...entry, id: nextId() };
    setEntries(prev => [...prev, newEntry]);
    return newEntry;
  };

  const handleSend = async (text: string) => {
    const trimmedText = text.trim();
    if (!trimmedText || isLoading) return;

    addEntry({ type: 'user', content: trimmedText });
    setIsLoading(true);
    setConversationActive(true);

    try {
      const response = await sendCreateOppMessage('request', { query: trimmedText });

      if (response.type === 'confirmation') {
        addEntry({
          type: 'confirmation',
          content: '',
          confirmation: { options: response.confirmation.options },
        });
      } else {
        addEntry({ type: 'assistant', content: response.content });
      }
    } catch (err: any) {
      addEntry({ type: 'error', content: err?.message || 'Failed to process your message. Please try again.' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResolve = async (entryId: string, decisions: Record<string, boolean>) => {
    setIsLoading(true);

    // Mark this confirmation as resolved
    setEntries(prev => prev.map(e =>
      e.id === entryId && e.confirmation
        ? { ...e, confirmation: { ...e.confirmation, resolved: decisions } }
        : e
    ));

    try {
      const response = await sendCreateOppMessage('request', { decisions });

      if (response.type === 'confirmation') {
        addEntry({
          type: 'confirmation',
          content: '',
          confirmation: { options: response.confirmation.options },
        });
      } else {
        addEntry({ type: 'assistant', content: response.content });
      }
    } catch (err: any) {
      addEntry({ type: 'error', content: err?.message || 'Failed to process decisions. Please try again.' });
      // Undo the resolved state so user can retry
      setEntries(prev => prev.map(e =>
        e.id === entryId && e.confirmation
          ? { ...e, confirmation: { ...e.confirmation, resolved: undefined } }
          : e
      ));
    } finally {
      setIsLoading(false);
    }
  };

  const handleExit = () => {
    if (isWidget && onCloseWidget) {
      onCloseWidget();
    } else {
      navigate('/opportunities');
    }
  }

  const handleFinish = async () => {
    if (conversationActive) {
      try {
        await sendCreateOppMessage('finish');
      } catch {
        // ignore cleanup errors
      }
      setConversationActive(false);
      await queryClient.invalidateQueries({ queryKey: ['opportunities'] });
    }
    handleExit();
  };

  const lastEntry = entries[entries.length - 1];
  const hasPendingConfirmation = lastEntry?.type === 'confirmation' && !lastEntry.confirmation?.resolved;

  return {
    entries,
    isLoading,
    conversationActive,
    messagesEndRef,
    handleSend,
    handleResolve,
    handleFinish,
    handleExit,
    hasPendingConfirmation
  };
};
