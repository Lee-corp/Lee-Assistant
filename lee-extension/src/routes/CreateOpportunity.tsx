import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useRouting } from '~Shared/Context/RoutingContext';
import { UserMessage, AssistantMessage, ErrorMessage, ConfirmationMessage } from '~Shared/UI/ChatMessages';
import { sendCreateOppMessage, transcribeAudio } from '~Shared/Api';
import type { ConfirmationOption } from '~Shared/Api/chat.api';
import { useQueryClient } from '@tanstack/react-query';
import { useAudioRecorder } from '~Shared/Hooks';

interface ChatEntry {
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

export const CreateOpportunity = ({ isWidget = false, onCloseWidget }: { isWidget?: boolean; onCloseWidget?: () => void }) => {
  const { navigate } = useRouting();
  const queryClient = useQueryClient();

  const [input, setInput] = useState('');
  const [entries, setEntries] = useState<ChatEntry[]>([
    { id: nextId(), type: 'assistant', content: 'Describe the opportunity you want to create. Include as many details as you can - name, client, stage, expected close date, deal value, etc.' },
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [conversationActive, setConversationActive] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { isRecording, duration, startRecording, stopRecording, cancelRecording } = useAudioRecorder();

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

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

  const handleStopAndTranscribe = async () => {
    const blob = await stopRecording();
    if (blob.size === 0) return;

    setIsTranscribing(true);
    try {
      const { transcript } = await transcribeAudio(blob);
      setInput(transcript);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px';
        textareaRef.current.focus();
      }
    } catch (err: any) {
      addEntry({ type: 'error', content: err?.message || 'Failed to transcribe voice message. Please try again.' });
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    addEntry({ type: 'user', content: text });
    setIsLoading(true);
    setConversationActive(true);

    try {
      const response = await sendCreateOppMessage('request', text);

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
      const response = await sendCreateOppMessage('resolution', undefined, decisions);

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

  // TODO : refactor this code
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

  const handleExit = () => {
    if (isWidget && onCloseWidget) {
      onCloseWidget();
    } else {
      navigate('/opportunities');
    }
  }

  const autoResize = useCallback((event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const textarea = event.target;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  // Check if the last entry is a pending (unresolved) confirmation
  const lastEntry = entries[entries.length - 1];
  const hasPendingConfirmation = lastEntry?.type === 'confirmation' && !lastEntry.confirmation?.resolved;

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-6 py-4">
        <div className="flex items-center space-x-4">
          <button
            onClick={handleFinish}
            className="flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors duration-200"
          >
            {isWidget ? (
              <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            )}
          </button>
          <div>
            <h1 className="text-lg font-bold text-gray-800">Create Opportunity</h1>
            <p className="text-sm text-gray-500">Describe your opportunity in natural language</p>
          </div>
          {conversationActive && (
            <button
              onClick={handleFinish}
              className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all duration-200 hover:scale-105 shadow-lg text-sm"
            >
              Finish
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {entries.map((entry) => {
          if (entry.type === 'user') {
            return <UserMessage key={entry.id} content={entry.content} />;
          }
          if (entry.type === 'assistant') {
            return <AssistantMessage key={entry.id} content={entry.content} />;
          }
          if (entry.type === 'error') {
            return <ErrorMessage key={entry.id} message={entry.content} retryAction={() => { }} />;
          }
          if (entry.type === 'confirmation' && entry.confirmation) {
            return (
              <ConfirmationMessage
                key={entry.id}
                options={entry.confirmation.options}
                onResolve={(decisions) => handleResolve(entry.id, decisions)}
                isLoading={isLoading && !entry.confirmation.resolved}
                resolved={entry.confirmation.resolved}
              />
            );
          }
          return null;
        })}

        {/* Loading indicator */}
        {isLoading && !hasPendingConfirmation && (
          <div className="flex mb-4">
            <div className="w-8 h-8 rounded-full overflow-hidden mr-3 shadow-md">
              <img src={require('/assets/icon.png')} alt="Lee AI" className="w-full h-full object-cover" />
            </div>
            <div className="w-8 h-8 rounded-full overflow-hidden shadow-md">
              <div className="w-full h-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area — hidden while a confirmation is pending */}
      {!hasPendingConfirmation && (
        <div className="bg-white/80 backdrop-blur-sm border-t border-gray-200/50 p-6">
          {isRecording ? (
            <div className="flex items-center space-x-4">
              <button
                onClick={cancelRecording}
                className="flex-shrink-0 w-10 h-10 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center transition-colors"
                title="Cancel recording"
              >
                <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
              <div className="flex-1 flex items-center space-x-3 px-6 py-4 bg-red-50 rounded-2xl">
                <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                <span className="text-red-600 font-medium text-sm">Recording {formatDuration(duration)}</span>
              </div>
              <button
                onClick={handleStopAndTranscribe}
                className="flex-shrink-0 w-10 h-10 rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 flex items-center justify-center transition-all shadow-lg"
                title="Stop and transcribe"
              >
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
              </button>
            </div>
          ) : isTranscribing ? (
            <div className="flex items-center justify-center px-6 py-4 bg-indigo-50 rounded-2xl">
              <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mr-3" />
              <span className="text-indigo-600 font-medium text-sm">Transcribing...</span>
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="flex items-center space-x-4">
              <div className="flex-1 relative">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    autoResize(e);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Describe your opportunity..."
                  disabled={isLoading}
                  rows={1}
                  className="w-full px-6 py-4 bg-gray-100 rounded-2xl border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800 pr-20 resize-none overflow-hidden min-h-[56px] max-h-[120px]"
                  style={{ height: 'auto' }}
                />
                {input.trim() ? (
                  <button
                    type="submit"
                    disabled={isLoading || !input.trim()}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 font-medium shadow-lg text-sm"
                  >
                    Send
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startRecording}
                    disabled={isLoading}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 w-10 h-10 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 shadow-lg flex items-center justify-center"
                    title="Record voice message"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

export default CreateOpportunity;
